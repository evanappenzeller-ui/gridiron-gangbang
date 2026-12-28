// Weekly parlay (#/lay). Display the current slip first; history and season stats
// are separate views of the same merged league file and live submissions.
// Data: data/lay.json {stake, legs, weeks: [{year, week, placer?, legs: [{by, for?, bet, hit: true|false|null, stat?}]}]}.
// stat: what a settled leg came to ("1 catch for 7 yds", "Bears won 23–12"), shown under it like the tracker's note.
// A leg with `for` was submitted by `by` in another manager's slot: it counts on `by`'s record.
// Live legs: managers enter their leg for the week in the "Your leg" card (core/lay.js, Firestore); they show on the
// slip as pending until data/lay.json carries that manager's leg with its result.
// Live tracking (core/laytrack.js): the live week's and the week before's pending legs are scored against ESPN's games
// and box scores as they play: a note under each leg ("38 rec yds · 50+ · 3rd 4:12") and, once one is decided, a hit or
// a miss (auto: true) until data/lay.json carries the result. Owner: LAY.
// The leg box reads nicknames and short names ("CMC", "JSN", "Bijan", "Joey B") as the player's real name, and
// autofills like a search box: players and teams while a name is typed, then bets for that player or team.
import * as ui from '../core/ui.js';
import * as data from '../core/data.js';
import * as live from '../core/lay.js';
import * as track from '../core/laytrack.js';
import {youButtonHTML} from './you.js';

const esc = data.esc;
const LAY_URL = new URL('../../data/lay.json', import.meta.url).href;

let selectedYear = null;
const viewYear = () => selectedYear || data.SEASONS[0]?.year;
const activeWeek = () => { const w = live.liveWeek(); return w && w.year === viewYear() ? w : null; };
let LAY = null, layP = null, layErr = false, layAt = Date.now();
function loadLay({fresh} = {}) {
  if (layP && !fresh) return layP;
  layP = fetch(LAY_URL, fresh ? {cache: 'no-cache'} : {}).then(r => {
    if (!r.ok) throw new Error('lay.json HTTP ' + r.status);
    return r.json();
  }).then(j => {
    if (!j || !Array.isArray(j.weeks)) throw new Error('lay.json has no "weeks" list');
    LAY = j; layErr = false;
    return j;
  }).catch(e => { layP = null; layErr = true; throw e; });
  return layP;
}

// ---------------------------------------------------------------------------------------------- Live legs
// weekKey -> legs entered in the app (core/lay.js), for the live week, the one before it, and every earlier week of the
// season that data/lay.json doesn't have all the legs of yet (Nov 23 2026, Evan: "Ensure the lay shows up on the
// 'every slip' section after each week"): a week's legs stay on its slip after the league moves on, graded from ESPN's
// box scores (core/laytrack.js), until data/lay.json has them with results.
const LIVE = new Map();
const TRK = new Map(); // weekKey -> laytrack's tracked week {games, boxes, at}
let liveErr = null;
const wkey = (y, w) => `${y}-w${w}`;
// data/lay.json's weeks with the live legs merged in (a manager's leg in the file wins), plus the live week itself
// when the file doesn't have it yet. Rebuilt on every fill.
let WEEKS = [];
function buildWeeks() {
  const ws = LAY.weeks.filter(w => w.year === viewYear()).map(w => Object.assign({}, w, {legs: legsOf(w).map(l => Object.assign({}, l))}));
  const lw = activeWeek();
  if (lw && !ws.some(w => w.year === lw.year && w.week === lw.week)) ws.push({year: lw.year, week: lw.week, legs: []});
  // An earlier week with legs only in the app (not in data/lay.json yet) gets its own slip.
  LIVE.forEach((L, k) => {
    const m = /^(\d{4})-w(\d{1,2})$/.exec(k);
    if (!m || +m[1] !== viewYear() || !L || !L.length || ws.some(w => w.year === +m[1] && w.week === +m[2])) return;
    ws.push({year: +m[1], week: +m[2], legs: []});
  });
  ws.sort((a, b) => a.year - b.year || a.week - b.week);
  ws.forEach(w => {
    const L = LIVE.get(wkey(w.year, w.week));
    if (!L) return;
    const covered = new Set(w.legs.map(l => l.for || l.by));
    L.filter(l => !covered.has(l.by)).forEach(l => w.legs.push({by: l.by, bet: l.bet, hit: null, live: true, me: l.me, nick: l.nick}));
  });
  // Pending legs of a tracked week: ESPN's live state, and a provisional hit / miss once decided.
  ws.forEach(w => {
    const T = TRK.get(wkey(w.year, w.week));
    if (!T) return;
    w.tracked = true;
    w.legs.forEach(l => {
      if (settled(l)) return;
      l.trk = track.evaluate(l.bet, T);
      if (l.trk.st === 'hit' || l.trk.st === 'miss') { l.hit = l.trk.st === 'hit'; l.auto = true; }
    });
  });
  WEEKS = ws;
  return ws;
}

// ---------------------------------------------------------------------------------------------- Derivations
const legsOf = w => Array.isArray(w.legs) ? w.legs : [];
const settled = l => l.hit === true || l.hit === false;
const STAKE = () => Number(LAY && LAY.stake) || 5;
const SIZE = () => Number(LAY && LAY.legs) || 12;

// The lowest final score of the fantasy week before: {id, pts} or null (week 1, or not played yet).
function lowestOf(year, week) {
  const s = data.seasonByYear(year);
  if (!s || week < 1) return null;
  let low = null;
  s.games.filter(g => g.week === week).forEach(g => {
    [[g.a, g.sa], [g.b, g.sb]].forEach(([id, pts]) => { if (Number.isFinite(pts) && (!low || pts < low.pts)) low = {id, pts}; });
  });
  return low;
}
function placerOf(w) {
  if (w.placer) return {id: w.placer, pts: null};
  return lowestOf(w.year, w.week - 1);
}
// 'hit' (every leg hit), 'bust' (a leg missed), 'live' (legs pending, none missed), 'open' (no legs yet).
function statusOf(w) {
  const L = legsOf(w);
  if (!L.length || (L.length < SIZE() && !L.some(settled))) return 'open'; // legs still coming in
  if (L.some(l => l.hit === false)) return 'bust';
  return L.length >= SIZE() && L.every(l => l.hit === true) ? 'hit' : 'live';
}
function tally(w) {
  const L = legsOf(w);
  return {n: L.length, hit: L.filter(l => l.hit === true).length, miss: L.filter(l => l.hit === false).length};
}
function records() {
  const R = {};
  data.ids.forEach(id => { R[id] = {id, w: 0, l: 0, streak: 0}; });
  WEEKS.forEach(w => legsOf(w).forEach(l => {
    const r = R[l.by] || (R[l.by] = {id: l.by, w: 0, l: 0, streak: 0});
    if (l.hit === true) r.w++;
    else if (l.hit === false) r.l++;
  }));
  // Current streak: consecutive settled legs from the latest back, + for hits, - for misses.
  Object.values(R).forEach(r => {
    const mine = [];
    WEEKS.forEach(w => legsOf(w).forEach(l => { if (l.by === r.id && settled(l)) mine.push(l.hit); }));
    let s = 0;
    for (let i = mine.length - 1; i >= 0; i--) {
      if (!s) s = mine[i] ? 1 : -1;
      else if ((s > 0) === mine[i]) s += s > 0 ? 1 : -1;
      else break;
    }
    r.streak = s;
  });
  return Object.values(R).sort((a, b) => b.w - a.w || a.l - b.l || data.name(a.id).localeCompare(data.name(b.id)));
}

// ---------------------------------------------------------------------------------------------- Pieces
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const money = n => '$' + (Number.isInteger(n) ? n : n.toFixed(2));
function markOf(l) {
  if (l.trk && l.trk.st === 'live' && !settled(l)) return `<span class="ly-mark is-going" role="img" aria-label="In progress"><i></i></span>`;
  if (l.hit === true) return `<span class="ly-mark is-hit">${ui.icon('check', {label: 'Hit'})}</span>`;
  if (l.hit === false) return `<span class="ly-mark is-miss">${ui.icon('x', {label: 'Missed'})}</span>`;
  return `<span class="ly-mark is-live">${ui.icon('clock', {label: 'Pending'})}</span>`;
}
// A filed pick can have a substitute; a live one can have been entered by an admin.
function credit(l) {
  const by = l.live && l.me !== l.by ? (l.me ? data.name(l.me) : l.nick) : '';
  return [l.for && 'For ' + data.name(l.for), by && 'Entered by ' + by].filter(Boolean).join(' · ');
}
function currentWeek() {
  const lw = activeWeek();
  return lw && WEEKS.find(w => w.year === lw.year && w.week === lw.week);
}
const legOf = (w, id) => w ? legsOf(w).find(l => (l.for || l.by) === id) || null : null;
const missingOf = w => data.ids.filter(id => !legOf(w, id));

const ST_TXT = {live: 'Live', pre: 'Open', na: 'Untracked', hit: 'Hit', miss: 'Miss'};
const ORDER = {live: 0, pre: 1, na: 2, hit: 3, miss: 4};
function trackRows(w) {
  return legsOf(w).map(l => ({l, r: settled(l) && !l.auto
    ? {st: l.hit ? 'hit' : 'miss', note: l.stat || 'Settled by the league'}
    : (l.trk || {st: 'pre', note: l.stat || 'Waiting for game data'})}));
}
function barHTML(r) {
  if (r.v == null || r.n == null || !(r.n > 0) || r.st === 'hit' || r.st === 'miss') return '';
  const f = Math.max(0, Math.min(1, r.v / r.n));
  return `<span class="lv-bar" role="img" aria-label="${esc(`${r.v} of ${r.n}`)}"><i style="--f:${f}"></i></span>`;
}

function slipLeg({l, r}, me) {
  const slot = l.for || l.by, g = r.game;
  const parts = track.slipParts(l.bet, g ? [g] : weekGames());
  const canEdit = l.live && live.isAdmin(me);
  const attribution = credit(l);
  const note = l.stat || r.note;
  const game = g ? `${g.away.abbr} @ ${g.home.abbr} · ${track.gameClock(g)}` : '';
  const source = l.auto ? 'Provisional result from ESPN' : settled(l) ? 'League result' :
    r.st === 'na' ? 'No automatic result available' : g ? 'Tracked by ESPN' : 'Awaiting game data';
  return `<li><details class="sl-pick" data-ly-leg="${esc(slot)}">
    <summary>${ui.avatar(l.by, {size: 32, you: slot === me})}
      <span class="sl-pick-text">
        <span class="sl-by">${esc(data.name(l.by))}${slot === me ? ' · You' : ''}${attribution ? ' · ' + esc(attribution) : ''}</span>
        <strong>${esc(l.bet)}</strong>
        ${note && r.st !== 'pre' ? `<span class="sl-progress">${esc(note)}</span>` : ''}
        ${barHTML(r)}
      </span>
      <span class="sl-result is-${r.st}">${ST_TXT[r.st]}</span>
      ${ui.icon('chevron-down', {size: 16, cls:'sl-arrow'})}
    </summary>
    <div class="sl-info">
      ${parts ? `<p>${esc(parts.market)} · ${esc(parts.pick)}</p>` : ''}
      ${game ? `<p>${esc(game)}</p>` : ''}
      <p>${esc(source)}</p>
      ${canEdit ? `<button type="button" data-ly-admin-edit="${esc(l.by)}">Edit ${esc(data.name(l.by))}’s leg</button>` : ''}
    </div>
  </details></li>`;
}

function gameHead(g) {
  if (!g) return '';
  const side = t => esc(t.abbr) + (g.state === 'pre' ? '' : ` ${t.score || 0}`);
  return `<h3 class="sl-game">${side(g.away)} @ ${side(g.home)} <span>${esc(track.gameClock(g))}</span></h3>`;
}

function trackerHTML(w, me, filter = 'all') {
  const rows = trackRows(w), missing = missingOf(w);
  const filters = [
    ['all', 'All', rows],
    ['open', 'Open', rows.filter(x => !settled(x.l))],
    ['hit', 'Hit', rows.filter(x => x.l.hit === true)],
    ['miss', 'Miss', rows.filter(x => x.l.hit === false)]
  ];
  const switches = filters.map(([id, label, list]) =>
    `<button type="button" data-ly-filter="${id}" aria-pressed="${id === filter}">${label} <b>${list.length}</b></button>`).join('');
  const groups = new Map();
  for (const row of filters.find(([id]) => id === filter)[2]) {
    const g = row.r.game, key = g?.id;
    if (!groups.has(key)) groups.set(key, {g, rows: []});
    groups.get(key).rows.push(row);
  }
  const rank = g => !g ? 3 : g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2;
  const list = [...groups.values()].sort((a, b) => rank(a.g) - rank(b.g) || (a.g && b.g ? a.g.kickoff - b.g.kickoff : 0));
  const picks = list.map(group => gameHead(group.g) + '<ul class="sl-list">' +
    group.rows.sort((a, b) => ORDER[a.r.st] - ORDER[b.r.st] || data.name(a.l.by).localeCompare(data.name(b.l.by)))
      .map(x => slipLeg(x, me)).join('') + '</ul>').join('');
  const closed = live.isClosed(w.year, w.week);
  const waiting = filter === 'all' && missing.length ? `
    <h3 class="sl-game">${closed ? 'No submission' : 'Waiting on'} <span>${missing.length} of ${SIZE()}</span></h3>
    <ul class="sl-wait">${missing.map(id => `<li>${ui.avatar(id, {size: 28, you: id === me})}
      <span>${esc(data.name(id))}${id === me ? ' · You' : ''}</span>
      ${id === me && (!closed || live.isAdmin(me)) ? '<button type="button" data-ly-mine>Add leg</button>' :
        live.isAdmin(me) ? `<button type="button" data-ly-admin-edit="${esc(id)}" aria-label="Add leg for ${esc(data.name(id))}">Add leg</button>` : ''}
    </li>`).join('')}</ul>` : '';
  const empty = {all: 'No submissions yet.', open: 'No open legs.', hit: 'No hits yet.', miss: 'No misses yet.'};
  return `<section class="sl-track" aria-label="Weekly legs">
    <div class="sl-filters" role="group" aria-label="Filter submitted legs">${switches}</div>
    ${picks || (!waiting ? `<p class="sl-empty" role="status">${empty[filter]}</p>` : '')}
    ${waiting}
  </section>`;
}

function weekHTML(w, me, st) {
  const t = tally(w), p = placerOf(w), closed = live.isClosed(w.year, w.week);
  const status = t.miss ? 'Busted' : t.hit >= SIZE() ? 'Cashed' : closed ? 'Closed' : 'Closes';
  const deadline = status === 'Closes' ? ' ' + esc(live.closeText(w.year, w.week)) : '';
  const slots = Array.from({length: SIZE()}, (_, i) => {
    const leg = w.legs[i];
    return `<i class="${!leg ? '' : !settled(leg) ? 'is-in' : leg.hit ? 'is-hit' : 'is-miss'}"></i>`;
  }).join('');
  const why = p?.pts != null ? ` · Week ${w.week - 1} low: ${data.fmt(p.pts)}` : '';
  const placement = p ? `<b>${esc(data.name(p.id))}</b> places it${why}` : 'Lowest scorer places the bet';
  return `<div class="sl-week">
    <section class="sl-summary" aria-label="Week ${w.week} status">
      <div class="sl-count"><h2>${t.n} <span>of ${SIZE()} legs in</span></h2><span>${status}${deadline}</span></div>
      <div class="sl-meter" aria-hidden="true">${slots}</div>
      <p>${money(STAKE())} stake · ${placement}</p>
    </section>
    ${entryHTML(st, me)}
    ${trackerHTML(w, me, st.filter)}
  </div>`;
}

// All changes flow through core/lay.js, including edits made by a league admin.
function entryHTML(st, me) {
  const w = currentWeek();
  const admin = live.isAdmin(me), closed = live.isClosed(w.year, w.week) && !admin;
  const target = st.target || me;
  const leg = legOf(w, target);
  const forLink = !admin ? '' : st.target && st.target !== me
    ? '<button type="button" class="ly-for" data-ly-mine>Back to your leg</button>'
    : '<button type="button" class="ly-for" data-ly-for>Edit another leg</button>';
  let inner;
  if (!target) {
    inner = closed ? 'Entries closed' : ui.button({label: 'Pick who you are', kind: 'primary', size: 's', attrs: {'data-you': ''}});
  } else if (leg && (!st.editing || closed || !leg.live)) {
    const label = target === me ? 'Your leg' : data.name(target) + '’s leg';
    inner = `<div class="sl-saved">${markOf(leg)}<div><small>${esc(label)}</small><strong>${esc(leg.bet)}</strong></div></div>`
      + (closed || !leg.live ? '' : `<div class="sl-actions">
        <button type="button" data-ly-edit>Edit</button><button type="button" data-ly-remove>Remove</button>
      </div>`);
  } else if (closed) {
    inner = '<p>No leg submitted before the deadline.</p>';
  } else {
    const val = st.draft ?? leg?.bet ?? '';
    const who = target === me ? 'Your leg' : 'Leg for ' + data.name(target);
    inner = `<form class="ly-form" data-ly-form autocomplete="off">
      <label class="ly-who" for="ly-bet">${ui.avatar(target, {size: 24, you: target === me})}
        <span>${esc(data.name(target))}</span>${target === me ? ' · Your leg' : ' · Admin entry'}
      </label>
      <div class="ly-field" data-ly-field>
        <input class="ly-in" id="ly-bet" name="bet" type="text" maxlength="${live.BET_MAX}" enterkeyhint="send" autocapitalize="words" autocorrect="off" spellcheck="false" placeholder="e.g. CMC anytime TD" aria-label="${esc(who)}" aria-describedby="ly-read" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ly-sug" value="${esc(val)}">
        <ul class="ly-sug" id="ly-sug" role="listbox" aria-label="Suggestions" data-ly-sug hidden></ul>
      </div>
      <p class="ly-read${unread(val) ? ' is-unread' : ''}" id="ly-read" data-ly-read aria-live="polite">${readHTML(val)}</p>
      ${ui.button({label: leg ? 'Save' : 'Submit', kind: 'primary', size: 's', type: 'submit', attrs: {'data-ly-submit': ''}})}
      ${leg ? '<button type="button" data-ly-cancel>Cancel</button>' : ''}
    </form>`;
  }
  const error = liveErr === 'denied' ? '<p class="ly-note">League submissions are unavailable.</p>' : '';
  return `<section class="ly-entry" aria-label="Your leg">${inner}${error}${forLink}</section>`;
}

// The entry's preview: the leg in standard wording (what gets saved and tracked), or how to word it.
const weekGames = () => { const lw = activeWeek(), T = lw && TRK.get(wkey(lw.year, lw.week)); return T ? T.games : null; };
// Not readable (yet): the hint hides while the autofill list is open.
const unread = text => !!String(text || '').trim() && !track.describe(text, weekGames());
function setRead(st, text) {
  const r = st.body.querySelector('[data-ly-read]');
  if (!r) return;
  r.innerHTML = readHTML(text);
  r.classList.toggle('is-unread', unread(text));
}
function readHTML(text) {
  if (!String(text || '').trim()) return '';
  const d = track.describe(text, weekGames());
  if (d && track.needsLine(text)) return `${ui.icon('check-circle', {size: 16})}<span>Saves as <b>${esc(d)}</b>. <span class="ly-read-hint">Add the line (like "Over 4.5") to settle it automatically.</span></span>`;
  if (d) return `${ui.icon('check-circle', {size: 16})}<span>Saves as <b>${esc(d)}</b></span>`;
  return `${ui.icon('info', {size: 16})}<span class="ly-read-hint">Saves as typed, without live tracking.</span>`;
}

// ---------------------------------------------------------------------------------------------- Autofill
// Suggestions under the leg box as it's typed, like a search box: players and teams while a name is typed (picking one
// fills the name and shows bets for him), then whole bets. What you typed stays plain, the rest of each one is bold.
const SUG_MAX = 5;
const SUG_IC = {player: 'person', team: 'shield', bet: 'search'};
function sugLabel(label, typed) {
  const toks = String(typed).toLowerCase().split(/\s+/).map(t => t.replace(/\+$/, '')).filter(Boolean);
  return label.split(' ').map(w => {
    const i = toks.findIndex(t => w.toLowerCase().startsWith(t));
    if (i < 0) return `<b>${esc(w)}</b>`;
    const n = toks.splice(i, 1)[0].length;
    return esc(w.slice(0, n)) + (n < w.length ? `<b>${esc(w.slice(n))}</b>` : '');
  }).join(' ');
}
function sugHTML(list, typed) {
  return list.map((s, i) => `<li class="ly-opt" role="option" id="ly-opt-${i}" aria-selected="false" data-ly-opt="${i}">`
    + `<span class="ly-opt-ic">${ui.icon(SUG_IC[s.kind] || 'search')}</span>`
    + `<span class="ly-opt-mid"><span class="ly-opt-t">${sugLabel(s.label, typed)}</span>${s.sub ? `<span class="ly-opt-s">${esc(s.sub)}</span>` : ''}</span>`
    + (/\s$/.test(s.text) ? `<span class="ly-opt-go">${ui.icon('chevron-right')}</span>` : '') + `</li>`).join('');
}
// (Re)draws the list for the box's text; nothing to offer (or only what's already typed) closes it.
function showSug(st) {
  const inp = st.body.querySelector('.ly-in'), ul = st.body.querySelector('[data-ly-sug]');
  if (!inp || !ul) return;
  const typed = inp.value;
  const norm = x => x.trim().toLowerCase().replace(/\s+/g, ' ');
  // (not what's already typed, nor what it already saves as)
  const d = typed.trim() && track.describe(typed, weekGames());
  const list = typed.trim() ? track.suggest(typed, weekGames(), SUG_MAX).filter(s => norm(s.text) !== norm(typed) && (!d || norm(s.text) !== norm(d))) : [];
  const was = !ul.hidden;
  st.sug = list; st.sugAt = -1;
  inp.removeAttribute('aria-activedescendant');
  if (!list.length) { hideSug(st); return; }
  ul.innerHTML = sugHTML(list, typed);
  ul.hidden = false;
  inp.setAttribute('aria-expanded', 'true');
  inp.closest('[data-ly-field]').classList.add('is-open');
  if (!was) keepInView(ul);
}
function hideSug(st) {
  const inp = st.body.querySelector('.ly-in'), ul = st.body.querySelector('[data-ly-sug]');
  st.sug = []; st.sugAt = -1;
  if (ul) { ul.hidden = true; ul.innerHTML = ''; ul.closest('[data-ly-field]').classList.remove('is-open'); }
  if (inp) { inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); }
}
const sugOpen = st => !!(st.sug && st.sug.length);
function moveSug(st, d) {
  const n = st.sug.length, inp = st.body.querySelector('.ly-in');
  st.sugAt = st.sugAt < 0 ? (d > 0 ? 0 : n - 1) : (st.sugAt + d + n) % n;
  st.body.querySelectorAll('[data-ly-opt]').forEach((li, i) => { li.classList.toggle('is-active', i === st.sugAt); li.setAttribute('aria-selected', String(i === st.sugAt)); });
  inp.setAttribute('aria-activedescendant', 'ly-opt-' + st.sugAt);
  const li = st.body.querySelector('#ly-opt-' + st.sugAt);
  if (li) li.scrollIntoView({block: 'nearest'});
}
// A player or a team (or a bet still missing its number) fills the box and keeps going; a whole bet fills the box,
// ready to submit.
function pickSug(st, i) {
  const s = st.sug[i], inp = st.body.querySelector('.ly-in');
  if (!s || !inp) return;
  inp.value = s.text;
  inp.focus();
  try { inp.setSelectionRange(s.text.length, s.text.length); } catch (_) {}
  setRead(st, s.text);
  ui.haptic('light');
  if (/\s$/.test(s.text)) showSug(st); else hideSug(st);
}
// Opening under the keyboard: scroll the screen so the list shows, keeping the box on screen.
function keepInView(ul) {
  const sc = ul.closest('.screen'), field = ul.closest('[data-ly-field]');
  if (!sc || !field) return;
  const vv = window.visualViewport, top = vv ? vv.offsetTop : 0, bottom = top + (vv ? vv.height : innerHeight);
  const over = ul.getBoundingClientRect().bottom - bottom + 12, room = field.getBoundingClientRect().top - top - 64;
  if (over > 0 && room > 0) sc.scrollBy({top: Math.min(over, room), behavior: ui.RM ? 'auto' : 'smooth'});
}

// While the box is typed in, a redraw (live scores, someone else's leg) keeps the box itself (focus, keyboard,
// cursor, the open list) and swaps in everything around it. False when the new markup has no box in the same place.
function swapAround(root, html, keep) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const nu = tpl.content.querySelector('[data-ly-field]');
  const path = (top, el) => { const p = []; for (let e = el; e && e !== top; e = e.parentNode) p.unshift(e); return p; };
  const a = path(root, keep), b = nu ? path(tpl.content, nu) : [];
  if (!nu || !a.length || a[0].parentNode !== root || a.length !== b.length || a.some((e, i) => e.tagName !== b[i].tagName)) return false;
  let op = root, np = tpl.content;
  a.forEach((o, i) => {
    const n = b[i], kids = [...np.childNodes], at = kids.indexOf(n);
    [...op.childNodes].forEach(c => { if (c !== o) c.remove(); });
    kids.slice(0, at).forEach(c => op.insertBefore(c, o));
    kids.slice(at + 1).forEach(c => op.appendChild(c));
    if (o !== keep) {
      [...o.attributes].forEach(x => { if (!n.hasAttribute(x.name)) o.removeAttribute(x.name); });
      [...n.attributes].forEach(x => o.setAttribute(x.name, x.value));
    }
    op = o; np = n;
  });
  return true;
}

function tilesHTML() {
  const done = WEEKS.filter(w => statusOf(w) === 'hit' || statusOf(w) === 'bust');
  let n = 0, h = 0;
  WEEKS.forEach(w => legsOf(w).forEach(l => { if (settled(l)) { n++; if (l.hit) h++; } }));
  const best = done.reduce((b, w) => { const t = tally(w); return !b || t.hit > b.hit ? {hit: t.hit, n: t.n, week: w.week} : b; }, null);
  return `<div class="tiles ly-tiles">`
    + ui.statTile({label: 'Legs hit', value: n ? `${Math.round(h / n * 100)}%` : '—', sub: n ? `${h} of ${n}` : ''})
    + ui.statTile({label: 'Best slip', value: best ? `${best.hit}/${best.n}` : '—', sub: best ? `Week ${best.week}` : ''})
    + `</div>`;
}

// Each manager's leg record, compact: one line each (rank, name, record, how often they hit, their run of hits or
// misses: W3 / L2), under a header row. Tap one for the manager.
function recordsHTML(me) {
  const rows = records().map((r, i) => {
    const n = r.w + r.l, pct = n ? Math.round(r.w / n * 100) : null, run = Math.abs(r.streak) >= 2 ? r.streak : 0;
    const label = `${i + 1}. ${data.name(r.id)}${r.id === me ? ' (you)' : ''}: ${n ? `${data.recStr(r.w, r.l)}, ${pct}% hit` : 'no legs yet'}${run ? `, ${run > 0 ? 'hit' : 'missed'} the last ${Math.abs(run)}` : ''}.`;
    return `<a class="ly-br${r.id === me ? ' is-me' : ''}" href="#/managers/${encodeURIComponent(r.id)}" aria-label="${esc(label)}">`
      + `<span class="ly-br-rk n5">${i + 1}</span>${ui.avatar(r.id, {size: 24, you: r.id === me})}`
      + `<span class="ly-br-nm">${esc(data.name(r.id))}</span>`
      + `<span class="ly-br-rec n4">${n ? data.recStr(r.w, r.l) : '—'}</span>`
      + `<span class="ly-br-pct${pct == null ? ' is-none' : ''}">${pct == null ? '—' : pct + '%'}</span>`
      + `<span class="ly-br-run${run > 0 ? ' is-w' : run < 0 ? ' is-l' : ''}">${run ? (run > 0 ? 'W' : 'L') + Math.abs(run) : '—'}</span></a>`;
  }).join('');
  const head = `<div class="ly-bh" aria-hidden="true"><span></span><span>Manager</span><span>W-L</span><span>Hit</span><span>Run</span></div>`;
  return ui.sectionHeader({title: 'Leg records'}) + `<div class="ly-board">${head}${rows}</div>`;
}

// ---------------------------------------------------------------------------------------------- By bet type
// Every settled leg by what kind of bet it was (core/laytrack.js betKind): how often each kind hits, its record, the
// manager best at it (two legs or more, more hit than missed), and for player props and totals which ones. Biggest
// hit rate first.
const BET_GROUPS = [
  {key: 'td', label: 'Anytime TD', icon: 'football', kinds: ['td']},
  {key: 'prop', label: 'Player props', icon: 'person', kinds: ['rec', 'recYds', 'rushYds', 'yds', 'passYds', 'passTd'], what: 'Yards, catches, passing TDs'},
  {key: 'spread', label: 'Spread', icon: 'swap', kinds: ['spread']},
  {key: 'ml', label: 'Moneyline', icon: 'versus', kinds: ['ml']},
  {key: 'total', label: 'Totals', icon: 'sort', kinds: ['teamTotal', 'gameTotal'], what: 'Team and game totals'},
  {key: 'other', label: 'Other', icon: 'mystery', kinds: [null]}
];
const KIND_LABEL = {rec: 'Catches', recYds: 'Rec yds', rushYds: 'Rush yds', yds: 'Yards', passYds: 'Pass yds', passTd: 'Pass TDs', teamTotal: 'Team', gameTotal: 'Game'};
function betTypes() {
  const G = BET_GROUPS.map(g => ({g, w: 0, l: 0, kinds: new Map(), by: new Map()}));
  WEEKS.forEach(w => legsOf(w).forEach(l => {
    if (!settled(l)) return;
    const k = track.betKind(l.bet), x = G.find(y => y.g.kinds.includes(k)) || G[G.length - 1];
    x[l.hit ? 'w' : 'l']++;
    const kr = x.kinds.get(k) || {w: 0, l: 0}, br = x.by.get(l.by) || {w: 0, l: 0};
    kr[l.hit ? 'w' : 'l']++; br[l.hit ? 'w' : 'l']++;
    x.kinds.set(k, kr); x.by.set(l.by, br);
  }));
  return G.filter(x => x.w + x.l).map(x => Object.assign(x, {n: x.w + x.l, rate: x.w / (x.w + x.l)}))
    .sort((a, b) => b.rate - a.rate || b.n - a.n);
}
function betTypesHTML() {
  const T = betTypes();
  if (!T.length) return '';
  const all = T.reduce((t, x) => t + x.n, 0), hits = T.reduce((t, x) => t + x.w, 0), avg = hits / all;
  const pct = r => Math.round(r * 100) + '%';
  const rows = T.map(x => {
    // the one best at it: the most hits, the fewest misses, two legs or more and more hit than missed
    const best = [...x.by].filter(([, r]) => r.w + r.l >= 2 && r.w > r.l).sort((a, b) => b[1].w - a[1].w || a[1].l - b[1].l)[0];
    const parts = x.g.kinds.length > 1 ? x.g.kinds.filter(k => x.kinds.has(k)).map(k => ({k, r: x.kinds.get(k)})) : [];
    const subs = [`${plural(x.n, 'leg')}`, x.l ? `${x.l} missed` : 'never missed', best ? `best: ${data.name(best[0]).split(' ')[0]} ${data.recStr(best[1].w, best[1].l)}` : ''].filter(Boolean);
    const tone = x.rate >= Math.max(.6, avg) ? 'is-up' : x.rate < .5 ? 'is-down' : 'is-mid';
    return `<li class="ly-bt ${tone}" aria-label="${esc(`${x.g.label}: ${pct(x.rate)} hit, ${data.recStr(x.w, x.l)} in ${plural(x.n, 'leg')}.${best ? ` Best: ${data.name(best[0])}, ${data.recStr(best[1].w, best[1].l)}.` : ''}`)}">`
      + `<span class="ly-bt-ic">${ui.icon(x.g.icon)}</span>`
      + `<span class="ly-bt-main"><span class="ly-bt-top"><span class="ly-bt-nm">${esc(x.g.label)}</span><span class="ly-bt-rec n4">${data.recStr(x.w, x.l)}</span><span class="ly-bt-pct n5">${pct(x.rate)}</span></span>`
      + `<span class="ly-bt-bar"><i style="--f:${x.rate.toFixed(3)}"></i><b style="--a:${avg.toFixed(3)}"></b></span>`
      + `<span class="ly-bt-sub">${esc(subs.join(' · '))}</span>`
      + (parts.length ? `<span class="ly-bt-parts">${parts.map(({k, r}) => `<span class="ly-bt-part"><span>${esc(KIND_LABEL[k] || k)}</span> <b class="n4">${data.recStr(r.w, r.l)}</b></span>`).join('')}</span>` : '')
      + `</span></li>`;
  }).join('');
  // The headline: the surest kind of leg and the shakiest (three legs or more each).
  const big = T.filter(x => x.n >= 3), top = big[0], low = big[big.length - 1];
  const lead = top && low && top !== low && top.rate > low.rate
    ? `<p class="ly-bt-lead"><b>${esc(top.g.label)}</b> legs hit ${pct(top.rate)} of the time; <b>${esc(low.g.label.toLowerCase())}</b> only ${pct(low.rate)}.</p>` : '';
  return ui.sectionHeader({title: 'By bet type'})
    + `<section class="ly-types" aria-label="Hit rate by bet type">${lead}`
    + `<p class="ly-bt-key"><span>${plural(all, 'settled leg')} · ${pct(avg)} hit overall</span><span class="ly-bt-avg" aria-hidden="true"><b></b>League average</span></p>`
    + `<ul class="ly-bts">${rows}</ul></section>`;
}

// Past slips, compact and in week order: one card per week (week, placer, a square per leg, the result); tap to open
// its legs as one-line rows (with what a settled leg came to, its stat, in small type under it).
function weeksHTML(me) {
  const past = WEEKS.filter(w => legsOf(w).length).filter(w => !activeWeek() || w !== currentWeek() || statusOf(w) === 'hit' || statusOf(w) === 'bust');
  if (!past.length) return '';
  return ui.sectionHeader({title: 'Every slip'}) + `<div class="ly-slips">` + past.reverse().map(w => {
    const t = tally(w), st = statusOf(w), p = placerOf(w);
    const squares = legsOf(w).map(l => `<i class="${l.hit === true ? 'is-hit' : l.hit === false ? 'is-miss' : ''}"></i>`).join('');
    const res = st === 'hit' ? 'Cashed' : `${t.hit}/${t.n}`;
    // What a leg came to: the file's stat, else (a leg graded from ESPN's box scores) the tracker's words.
    // (the score stays in: there's no game header here, so a spread or a total reads "GB +3 · GB 45–27 NE")
    const statOf = l => l.stat || (l.trk && l.trk.st !== 'pre' ? String(l.trk.note || '').split(' · ').filter(x => x && !/^(Q\d|QOT|Half|Final|Live)\b/.test(x)).join(' · ') : '');
    const legs = legsOf(w).map(l => `<li class="ly-cl${l.hit === false ? ' is-miss' : l.hit === true ? ' is-hit' : ''}">${ui.avatar(l.by, {size: 22, you: l.by === me})}`
      + (statOf(l) ? `<span class="ly-cl-main"><span class="ly-cl-bet">${esc(l.bet || '—')}</span><span class="ly-cl-stat">${esc(statOf(l))}</span></span>`
        : `<span class="ly-cl-bet">${esc(l.bet || '—')}</span>`)
      + `<span class="ly-cl-who">${esc([data.name(l.by),credit(l)].filter(Boolean).join(' · '))}</span>${markOf(l)}</li>`).join('');
    return `<details class="ly-slip is-${st}" data-ly-slip="${w.year}-${w.week}"><summary class="ly-slip-h">`
      + `<span class="ly-slip-wk n4">W${w.week}</span>`
      + `<span class="ly-slip-mid"><span class="ly-sq" aria-hidden="true">${squares}</span>`
      + `<span class="ly-slip-sub">${esc([p ? data.name(p.id).split(' ')[0] + ' placed' : '', t.miss ? `${t.miss} missed` : st === 'hit' ? 'Every leg hit' : ''].filter(Boolean).join(' · '))}</span></span>`
      + `<span class="ly-slip-res n5 is-${st}">${res}</span>${ui.icon('chevron-down', {cls: 'ly-slip-chev'})}</summary>`
      + `<ul class="ly-cls">${legs}</ul></details>`;
  }).join('') + `</div>`;
}

function bodyHTML(st) {
  if (!LAY) {
    if (layErr) return ui.empty({icon: 'football', title: "Couldn't load the parlay.", body: 'Check your connection.', action: {label: 'Try again', attrs: {'data-ly-retry': ''}}});
    return ui.skeleton('rows', 4, {label: 'Loading the parlay.'});
  }
  buildWeeks();
  const me = data.me(), w = currentWeek();
  const options = [...(w ? [['week', 'This week']] : []), ['history', 'History'], ['stats', 'Stats']];
  const panel = options.some(([id]) => st.panel === id) ? st.panel : options[0][0];
  const buttons = options.map(([id, label]) =>
    `<button type="button" data-ly-panel="${id}" aria-pressed="${panel === id}" aria-controls="sl-content">${label}</button>`).join('');
  let content;
  if (panel === 'week') content = weekHTML(w, me, st);
  else if (panel === 'history') content = weeksHTML(me) || '<p class="sl-empty" role="status">No saved slips for this season.</p>';
  else content = tilesHTML() + `<div class="sl-stats"><div>${recordsHTML(me)}</div><div>${betTypesHTML()}</div></div>`;
  return `<div class="sl-panels" role="group" aria-label="Parlay view">${buttons}</div>
    <div id="sl-content">${content}</div>`;
}

function eyebrow() {
  const w = activeWeek();
  return w ? `${w.year} · Week ${w.week}` : `${viewYear()} season`;
}

// ---------------------------------------------------------------------------------------------- View
const ST = new WeakMap();
function fill(ctx) {
  const st = ST.get(ctx);
  if (!st) return;
  const lw = activeWeek();
  const owner = [viewYear(), lw?.week, data.me()].join(':');
  if (st.owner !== owner) {
    st.panel = lw ? 'week' : 'history';
    st.filter = 'all';
    st.owner = owner;
    st.target = st.draft = null;
    st.editing = false;
  }
  const target = st.target || data.me();
  const draftKey = owner + ':' + target;
  if (st.draftKey !== draftKey) {
    st.draftKey = draftKey;
    st.draft = null;
    // Never carry a text field, selection or pending submit into a different person's slip.
    st.body.querySelector('.ly-in')?.remove();
    st.busy = false;
  }
  if (LAY) ensureWatched(ctx, st); // an earlier week the file is missing legs of (a no-op once watched)
  // (not while the tab's out of sight, built ahead from Pick'em or Matchup or left behind: the live legs and box
  // scores would redraw the whole season's slips every 30 seconds for no one. Drawn on the way back instead)
  if (!ctx.visible) { st.stale = true; return; }
  st.stale = false;
  const inp = st.body.querySelector('.ly-in');
  const focused = !!inp && document.activeElement === inp;
  if (inp) st.draft = inp.value;
  // Slips left open stay open through the redraws (every 30 seconds while games are on).
  const open = [...st.body.querySelectorAll('details[open]')].map(d =>
    d.dataset.lySlip ? `[data-ly-slip="${CSS.escape(d.dataset.lySlip)}"]` : `[data-ly-leg="${CSS.escape(d.dataset.lyLeg)}"]`);
  const active = document.activeElement;
  const key = ['data-ly-panel', 'data-ly-filter', 'data-ly-edit', 'data-ly-remove', 'data-ly-submit', 'data-ly-for', 'data-ly-mine']
    .find(attr => st.body.contains(active) && active.hasAttribute(attr));
  const focus = key ? `[${key}="${CSS.escape(active.getAttribute(key))}"]` :
    active?.matches('summary') && st.body.contains(active) ? active.parentElement.dataset.lySlip
      ? `[data-ly-slip="${CSS.escape(active.parentElement.dataset.lySlip)}"] summary`
      : `[data-ly-leg="${CSS.escape(active.parentElement.dataset.lyLeg)}"] summary` : null;
  const html = bodyHTML(st);
  const kept = focused && swapAround(st.body, html, inp.closest('[data-ly-field]'));
  if (!kept) { st.body.innerHTML = html; st.sug = []; st.sugAt = -1; }
  open.forEach(selector => { const d = st.body.querySelector(selector); if (d) d.open = true; });
  if (focus) st.body.querySelector(focus)?.focus({preventScroll:true});
  // Props whose player has no box score yet: look up his team (rosters) so the leg shows its game; redraw when found.
  WEEKS.forEach(w => {
    const T = w.tracked && TRK.get(wkey(w.year, w.week));
    const p = T && track.lookupPlayers(legsOf(w).filter(l => !settled(l)).map(l => l.bet), T);
    if (p) p.then(found => { if (found && ST.get(ctx) === st) fill(ctx); }, () => {});
  });
  const inp2 = st.body.querySelector('.ly-in');
  if (kept) { setRead(st, inp.value); if (sugOpen(st) && st.sugAt < 0) showSug(st); }
  else if (inp2 && focused) { inp2.focus(); try { inp2.setSelectionRange(inp2.value.length, inp2.value.length); } catch (_) {} }
  const eb = st.el.querySelector('.lt-eyebrow');
  if (eb) eb.textContent = eyebrow();
  ctx.refreshChrome();
}
function fetchAndFill(ctx, opts) {
  return loadLay(opts).then(() => fill(ctx), () => fill(ctx));
}

// The weeks whose app-entered legs (and ESPN tracking) the tab needs: the live week, the one before, and every earlier
// week of the season that data/lay.json doesn't have a leg in every slot of (once the file is loaded).
function archiveWeek() {
  const s = data.DATA?.seasons.find(s => s.year === viewYear());
  return activeWeek() || (s ? {year:s.year, week: Math.max(s.endWeek || 0, ...s.matchups.map(g => g.week))} : null);
}
function wantWeeks(lw) {
  const out = [lw.week, lw.week - 1];
  if (LAY) {
    for (let wk = 1; wk < lw.week - 1; wk++) {
      const f = (LAY.weeks || []).find(w => w.year === lw.year && w.week === wk);
      if ((f ? new Set(legsOf(f).map(l => l.for || l.by)).size : 0) < SIZE()) out.push(wk);
    }
  }
  return out.filter(w => w >= 1);
}
// Live legs for those weeks (resubscribed when the league moves on to a new week; a week the file turns out to need
// is added as soon as the file loads, by ensureWatched from fill).
function watchLive(ctx, st) {
  st.stops.forEach(f => f());
  st.stops = [];
  st.watched = new Set();
  st.tracking = new Set();
  const lw = archiveWeek();
  if (!lw) return;
  st.liveKey = wkey(lw.year, lw.week);
  ensureWatched(ctx, st);
}
function ensureWatched(ctx, st) {
  const lw = archiveWeek();
  if (!lw || !st.watched || st.liveKey !== wkey(lw.year, lw.week)) return;
  wantWeeks(lw).forEach(wk => {
    const k = wkey(lw.year, wk);
    if (st.watched.has(k)) return;
    st.watched.add(k);
    const beginTracking = legs => {
      const saved = (LAY?.weeks || []).find(w => w.year === lw.year && w.week === wk);
      const active = activeWeek();
      const isCurrent = active && active.year === lw.year && active.week === wk;
      if (st.tracking.has(k) || !(isCurrent || legs.length || legsOf(saved || {}).some(l => !settled(l)))) return;
      st.tracking.add(k);
      st.stops.push(track.track(lw.year, wk, T => { TRK.set(k, T); if (LAY) fill(ctx); }));
    };
    st.stops.push(live.subscribe(lw.year, wk, (legs, err) => {
      LIVE.set(k, legs);
      if (wk === lw.week) liveErr = err;
      beginTracking(legs);
      if (LAY) fill(ctx);
    }));
    beginTracking([]);
  });
}
function focusInput(st) {
  const i = st.body.querySelector('.ly-in');
  if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (_) {} }
}
const SAVE_MSG = {notyours: 'Only Evan can change someone else\u2019s leg.', closed: 'Legs are closed for this week.', invalid: 'Type a leg first.', denied: 'Saving legs isn\u2019t switched on yet.', failed: 'Couldn\u2019t save. Check your connection.'};
async function submitLeg(ctx, st) {
  if (st.busy) return;
  const inp = st.body.querySelector('.ly-in'), btn = st.body.querySelector('[data-ly-submit]');
  const target = st.target || data.me();
  const typed = inp ? inp.value.trim() : '';
  const bet = (typed && track.describe(typed, weekGames())) || typed;
  if (!target) return;
  if (!bet) { if (inp) { ui.shake(inp); inp.focus(); } return; }
  hideSug(st);
  st.busy = true;
  ui.setLoading(btn, true);
  const draftKey = st.draftKey;
  const r = await live.setLeg(target, bet);
  if (ST.get(ctx) !== st || st.draftKey !== draftKey) return;
  st.busy = false;
  ui.setLoading(btn, false);
  if (r === 'ok' || r === 'dev') {
    st.editing = false; st.draft = null;
    if (inp) inp.blur();
    ui.haptic('success');
    ui.toast(target === data.me() ? 'Your leg is in.' : `${data.name(target)}\u2019s leg is in.`, {icon: 'check'});
    fill(ctx);
  } else ui.toast(SAVE_MSG[r] || SAVE_MSG.failed, {icon: 'info'});
}
async function removeLeg(ctx, st) {
  const target = st.target || data.me();
  if (!target || st.busy) return;
  st.busy = true;
  const draftKey = st.draftKey;
  const r = await live.setLeg(target, null);
  if (ST.get(ctx) !== st || st.draftKey !== draftKey) return;
  st.busy = false;
  if (r === 'ok' || r === 'dev') { st.editing = false; st.draft = null; ui.toast('Leg removed.'); fill(ctx); }
  else ui.toast(SAVE_MSG[r] || SAVE_MSG.failed, {icon: 'info'});
}

/** Prefetched at idle after launch (app.js), so the first visit opens filled in. */
export function warm() { track.loadPlayers().catch(() => {}); return loadLay(); }

// Tab badge (app.js): a dot on the tab until this phone has opened it once, so newcomers find the tab past the edge.
const SEEN_KEY = 'gg-lay-seen';
export function badge() { return ui.lsGet(SEEN_KEY) !== '1'; }
function markSeen() {
  if (ui.lsGet(SEEN_KEY) === '1') return;
  ui.lsSet(SEEN_KEY, '1');
  dispatchEvent(new Event('gg:badge'));
}

const seasonOptions = () => data.SEASONS.map(s => `<option value="${s.year}"${s.year === viewYear() ? ' selected' : ''}>${s.year}${s.live ? ' · Current' : ' · Archived'}</option>`).join('');
function selectSeason(ctx) {
  const requested = Number(ctx.query?.y);
  selectedYear = data.SEASONS.find(s => s.year === requested)?.year || data.SEASONS.find(s => s.live)?.year || data.SEASONS[0]?.year;
}

export default {
  id: 'lay',
  title: 'Weekly parlay',

  render(ctx) {
    selectSeason(ctx);
    return ui.largeTitle({eyebrow: eyebrow(), title: 'Weekly parlay', trailing: youButtonHTML()})
      + `<label class="fh-year">Season <select data-lay-year aria-label="Parlay season">${seasonOptions()}</select></label><div class="ly-body">${bodyHTML({})}</div>`;
  },

  mount(el, ctx) {
    const st = {el, body: el.querySelector('.ly-body'), target: null, editing: false, draft: null, busy: false, stops: [], sug: [], sugAt: -1};
    ST.set(ctx, st);
    el.addEventListener('change', e => {
      if (e.target.matches('[data-lay-year]')) ctx.replace('/lay?y=' + Number(e.target.value));
    });
    watchLive(ctx, st);
    // The player list (nicknames, short names, autofill): legs already in redraw with real names once it's here.
    track.loadPlayers().then(() => { if (ST.get(ctx) === st && LAY) fill(ctx); }, () => {});
    el.addEventListener('click', e => {
      const t = e.target;
      const view = t.closest('[data-ly-panel]');
      const filter = t.closest('[data-ly-filter]');
      if (view || filter) {
        if (view) st.panel = view.dataset.lyPanel;
        if (filter) st.filter = filter.dataset.lyFilter;
        fill(ctx);
        return;
      }
      const opt = t.closest('[data-ly-opt]');
      if (opt) { pickSug(st, +opt.dataset.lyOpt); return; }
      if (t.closest('[data-ly-retry]')) { st.body.innerHTML = bodyHTML(st); fetchAndFill(ctx, {fresh: true}); return; }
      if (t.closest('[data-ly-edit]')) { st.editing = true; st.draft = null; fill(ctx); focusInput(st); return; }
      if (t.closest('[data-ly-cancel]')) { st.editing = false; st.draft = null; fill(ctx); return; }
      if (t.closest('[data-ly-remove]')) { removeLeg(ctx, st); return; }
      if (t.closest('[data-ly-mine]')) { st.target = null; st.editing = false; st.draft = null; fill(ctx); focusInput(st); return; }
      // Admin: Edit on a tracker card opens that leg in the entry card at the top.
      const ae = t.closest('[data-ly-admin-edit]');
      if (ae && live.isAdmin()) {
        const by = ae.dataset.lyAdminEdit;
        st.target = by === data.me() ? null : by; st.editing = true; st.draft = null;
        fill(ctx);
        const card = st.body.querySelector('.ly-entry');
        if (card) card.scrollIntoView({block: 'start', behavior: ui.RM ? 'auto' : 'smooth'});
        focusInput(st);
        return;
      }
      const f = t.closest('[data-ly-for]');
      if (f && live.isAdmin()) {
        ui.pickManager({title: 'Whose leg?', selected: st.target || data.me(), note: 'Admin: enter, change or remove any league member\u2019s leg.', returnFocus: f}).then(id => {
          if (!id || id === 'none' || !live.isAdmin() || st.panel !== 'week') return;
          st.target = id === data.me() ? null : id;
          st.editing = false; st.draft = null;
          fill(ctx);
          focusInput(st);
        });
      }
    });
    el.addEventListener('input', e => {
      if (!e.target.closest('.ly-in')) return;
      setRead(st, e.target.value);
      showSug(st);
    });
    // Autofill: arrows move through the list, Enter takes the highlighted one, Escape closes it. A tap on the list
    // must not take focus from the box (the keyboard stays up).
    el.addEventListener('keydown', e => {
      if (!e.target.closest('.ly-in') || !sugOpen(st)) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); moveSug(st, e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Enter' && st.sugAt >= 0 && !e.isComposing) { e.preventDefault(); pickSug(st, st.sugAt); }
      else if (e.key === 'Escape') { e.preventDefault(); hideSug(st); }
    });
    el.addEventListener('pointerdown', e => { if (e.target.closest('[data-ly-sug]')) e.preventDefault(); });
    el.addEventListener('mousedown', e => { if (e.target.closest('[data-ly-sug]')) e.preventDefault(); });
    el.addEventListener('focusin', e => {
      // Back in a half-typed box: offer the list again (not for a leg that already reads as a full bet).
      if (e.target.closest('.ly-in') && unread(e.target.value)) showSug(st);
    });
    el.addEventListener('focusout', e => {
      if (!e.target.closest('.ly-in')) return;
      setTimeout(() => { const i = st.body.querySelector('.ly-in'); if (!i || document.activeElement !== i) hideSug(st); }, 150);
    });
    el.addEventListener('submit', e => {
      if (!e.target.closest('[data-ly-form]')) return;
      e.preventDefault();
      submitLeg(ctx, st);
    });
    // Update the deadline even when no other member is entering a leg.
    ctx.timer(() => {
      const active = activeWeek();
      if (active && wkey(active.year, active.week) !== st.liveKey) watchLive(ctx, st);
      fill(ctx);
    }, 60000);
    if (!LAY) fetchAndFill(ctx);
    if (ctx.first) ui.stagger(el);
    if (ctx.visible) markSeen();
  },

  // Back on the tab: results in data/lay.json may have changed (refetched at most once every 2 minutes).
  onShow(ctx) {
    markSeen();
    const st = ST.get(ctx);
    if (st) fill(ctx);
    if (Date.now() - layAt > 2 * 60e3) { layAt = Date.now(); loadLay({fresh: true}).then(() => fill(ctx), () => {}); }
  },

  // 'data' (league.json reloaded: maybe a new week) refetches the slip too; 'me' redraws the highlights.
  update(ctx) {
    if (ctx.reason === 'params') {
      const y = Number(ctx.query?.y);
      selectedYear = data.SEASONS.some(s => s.year === y) ? y : data.SEASONS[0]?.year;
      const st=ST.get(ctx);
      if(st) { st.el.querySelector('[data-lay-year]').value=String(selectedYear); st.panel=activeWeek() ? 'week' : 'history'; st.filter='all'; watchLive(ctx,st); }
    }
    if (ctx.reason === 'data') {
      selectSeason(ctx);
      const st = ST.get(ctx), lw = activeWeek();
      if (st) st.el.querySelector('[data-lay-year]').innerHTML = seasonOptions();
      if (st && (!lw || wkey(lw.year, lw.week) !== st.liveKey)) watchLive(ctx, st);
      fill(ctx);
      fetchAndFill(ctx, {fresh: true});
      return;
    }
    fill(ctx);
  },

  unmount(el, ctx) {
    const st = ST.get(ctx);
    if (st) st.stops.forEach(f => f());
    ST.delete(ctx);
  }
};

