import * as data from '../core/data.js';
import * as ui from '../core/ui.js';
import * as nfl from '../core/nfl.js';
import {lineupAdvice} from '../core/lineup-advice.js';
import {loadNews, newsFor, markRead, season} from '../core/team-updates.js';
import {youButtonHTML} from './you.js';

const ST = new WeakMap();
const esc = data.esc;
const arrow = () => ui.icon('chevron-right', {size: 16});
const weekOf = s => Number(s?.currentWeek || s?.rosters?.week) || null;
const shortTime = (at, kickoff = false) => {
  if (!at) return '';
  // Historical Yahoo roster snapshots are wall time in New York; don't reinterpret those as UTC.
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at)) return at.slice(5, 10).replace('-', '/') + ' · ' + at.slice(11) + ' ET';
  const d = new Date(at);
  if (!Number.isFinite(+d)) return '';
  const date = kickoff ? {weekday: 'short'} : {month: 'short', day: 'numeric'};
  return d.toLocaleString('en-US', {...date, hour: 'numeric', minute: '2-digit'});
};
const stamp = at => shortTime(at) ? ' · ' + esc(shortTime(at)) : '';
const badge = count => count ? `<span class="mt-unread" aria-label="${count} unread">${count}</span>` : '';
const heading = (name, extra = '', action = '') =>
  `<header class="mt-heading"><h2>${name}${extra}</h2>${action}</header>`;

function hero(raw, me, week) {
  const s = data.seasonByYear(raw.year);
  const row = s?.table.find(r => r.id === me);
  const record = row ? `<span>${data.recStr(row.w, row.l, row.t)} · ${ui.ordinal(row.seed)} in regular season</span>` : '';
  const match = raw.inProgress && raw.schedule?.find(g => g.week === week && (g.a === me || g.b === me));
  const opponent = match && (match.a === me ? match.b : match.a);
  const score = id => {
    const pts = match.a === id ? match.pa : match.pb;
    return Number.isFinite(pts) ? data.fmt(pts) : '—';
  };
  const matchup = !opponent ? '' : `<a class="mt-match" href="#/live">
    <span class="mt-kicker">Week ${week} · Yahoo projections ${arrow()}</span>
    <span class="mt-match-teams"><span><b>${score(me)}</b>You</span><em>vs</em>
    <span><b>${score(opponent)}</b>${esc(data.name(opponent))}</span></span></a>`;
  return `<div class="mt-hero"><div class="mt-identity"><div>
    <p class="mt-kicker">${raw.year} · ${raw.inProgress ? (week ? 'Week ' + week : 'Season') : 'Final roster'}</p>
    <h1>${esc(data.teamIn(s, me))}</h1><a href="#/managers/${esc(me)}">${record}${arrow()}</a>
    </div>${youButtonHTML()}</div>${matchup}</div>`;
}

function suggestions(raw, advice, me) {
  const league = raw.yahoo?.league, team = raw.yahoo?.teams?.[me];
  const link = /^\d+$/.test(league) && /^\d+$/.test(team)
    ? `<a class="mt-yahoo" href="https://football.fantasysports.yahoo.com/f1/${league}/${team}/team" target="_blank" rel="noopener noreferrer">Open lineup in Yahoo ${arrow()}</a>`
    : '';
  const {moves, gain, warnings, message} = advice;
  const extra = gain > 0 ? `<b class="mt-gain">+${gain.toFixed(1)} pts</b>` : '';
  const swap = m => `<article class="mt-swap" data-start="${esc(m.start)}">
    <div><span>Start</span><strong>${esc(m.start)}</strong><b>${esc(m.slot)}</b></div>
    <div><span>Sit</span><strong>${esc(m.sit)}</strong>${moves.length > 1 ? `<b>+${m.gain.toFixed(1)}</b>` : ''}</div>
    <p>${esc(m.reason)}</p></article>`;
  return `<section class="mt-panel mt-advice">${heading('Start / sit', '', extra)}
    ${moves.length ? moves.map(swap).join('') : `<p class="mt-copy">${esc(message)}</p>`}
    ${warnings.length ? `<ul class="mt-warnings">${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    ${raw.inProgress ? link || '<p class="mt-note">Set your lineup in Yahoo Fantasy.</p>' : ''}
    </section>`;
}

function newsHTML(me, st) {
  const {items, checkedAt, error} = newsFor(me);
  const n = items.filter(item => !item.read).length;
  const action = n ? '<button type="button" data-read-all>Mark all read</button>' : '';
  const article = item => `<a class="mt-article${item.read ? '' : ' is-new'}" href="${esc(item.url)}"
    data-news-id="${esc(item.id)}" target="_blank" rel="noopener noreferrer">
    <span class="mt-byline">${esc(item.source)}${stamp(item.at)}${item.read ? '' : '<i>New</i>'}</span>
    <strong>${esc(item.title)}${item.players.some(n => item.title.includes(n)) ? '' : `<small>${esc(item.players.join(' · '))}</small>`}</strong>${arrow()}</a>`;
  const empty = error || st.newsError ? 'Player news is unavailable.' :
    st.loading ? 'Checking for updates…' : 'No recent headlines for your roster.';
  const more = items.length > 4 ? `<button type="button" data-news-toggle aria-expanded="${st.expanded}">${st.expanded ? 'Show fewer stories' : 'Show all ' + items.length + ' stories'}</button>` : '';
  return `<section class="mt-panel mt-news">${heading('Player news', badge(n), action)}
    ${items.length ? (st.expanded ? items : items.slice(0, 4)).map(article).join('') : `<p class="mt-copy">${empty}</p>`}
    ${more}
    ${checkedAt ? `<p class="mt-note">${error || st.newsError ? 'Showing saved news' : 'Last checked'}${stamp(checkedAt)}</p>` : ''}
    ${error || st.newsError ? '<button type="button" data-news-retry>Retry news</button>' : ''}
    </section>`;
}

const espnTeam = t => ({WAS: 'WSH', JAC: 'JAX', LA: 'LAR'})[t] || t;
function rosterHTML(raw, me, feed, week) {
  const ro = raw.rosters;
  const players = ro?.teams?.[me] || [];
  const current = raw.inProgress && Number(ro?.week) === week;
  const pp = current && Number(raw.proj?.week) === week ? raw.proj.teams?.[me] : null;
  const games = current && !feed?.stale && !feed?.error && feed?.week === week && feed?.year === raw.year ? feed.games : [];
  const byTeam = new Map();
  for (const g of games) {
    byTeam.set(g.home.abbr, {g, opp: 'vs ' + g.away.abbr});
    byTeam.set(g.away.abbr, {g, opp: '@ ' + g.home.abbr});
  }
  const player = ([name, pos, team, slot]) => {
    const status = ro.status?.[me]?.[name];
    const bye = current && Number(ro.byes?.[me]?.[name]) === week;
    const {g, opp} = byTeam.get(espnTeam(team)) || {};
    const tbd = g && (g.tbd || /POSTPON|CANCEL|SUSPEND/.test(g.status));
    const locked = g && !tbd && nfl.gameStarted(g);
    const when = !g ? '' : tbd ? 'TBD' : g.final ? 'Final' : locked ? 'Locked' : shortTime(g.kickoff, true);
    const detail = [pos, team, bye ? 'Bye' : opp].filter(Boolean).join(' · ');
    const projected = !bye && Number.isFinite(pp?.[name]) ? pp[name].toFixed(1) : '—';
    return `<div class="mt-player" data-player="${esc(name)}">
      <b class="mt-slot">${slot === 'W/R/T' ? 'FLEX' : esc(slot || '—')}</b>
      <div><strong>${esc(name)}</strong>${status ? `<em>${esc(status)}</em>` : ''}
        <small>${esc(detail)}${when && !bye ? ' · ' + esc(when) : ''}</small></div>
      <span>${locked ? ui.icon('lock', {size: 13, label: 'Locked'}) : ''}${projected}</span></div>`;
  };
  const group = (title, rows) => rows.length ? `<div class="mt-group"><h3>${title}<span>PPR proj.</span></h3>${rows.map(player).join('')}</div>` : '';
  const reserved = p => ['IR', 'IR+', 'NA'].includes(p[3]);
  return `<section class="mt-panel mt-roster">${heading('Roster', '', ro?.week ? `<span>Week ${Number(ro.week)}</span>` : '')}
    ${players.length ? '' : '<p class="mt-copy">No Yahoo roster is available for this team.</p>'}
    ${group('Starters', players.filter(p => p[3] && p[3] !== 'BN' && !reserved(p)))}
    ${group('Bench', players.filter(p => !p[3] || p[3] === 'BN'))}
    ${group('Reserve', players.filter(reserved))}
    <p class="mt-note">Yahoo roster${stamp(ro?.at)}
    ${pp ? `<br>${esc(raw.proj.src || 'Sleeper')} PPR projections${stamp(raw.proj.at)}` : ''}
    ${games.length ? '<br>NFL schedule and kickoff times from ESPN' : ''}</p></section>`;
}

function paint(st) {
  const raw = season(), me = data.me(), week = weekOf(raw);
  if (st.me !== me) { st.me = me; st.expanded = false; }
  if (!me || !raw) {
    st.el.innerHTML = me ? ui.empty({title: 'Waiting for league data'}) :
      '<div class="mt-panel mt-guest"><h2>Choose your team</h2><button type="button" data-you>Choose a league profile</button></div>';
    return;
  }
  const offline = navigator.onLine === false;
  const feed = offline ? null : st.feed;
  const advice = lineupAdvice(raw, me, feed);
  const status = offline ? 'Offline · Showing saved team data.' :
    feed?.error || feed?.stale ? 'Kickoff times are unavailable. Start / sit is paused.' : '';
  const html = `<div class="mt-wrap">${hero(raw, me, week)}
    ${status ? `<p role="status" class="mt-status">${status}</p>` : ''}
    <nav class="mt-jump" aria-label="My team sections">
      <button type="button" data-mt-go="advice">Start / sit</button>
      <button type="button" data-mt-go="news">News ${badge(newsFor(me).items.filter(item => !item.read).length)}</button>
      <button type="button" data-mt-go="roster">Roster</button>
    </nav>
    <div class="mt-grid"><div class="mt-rail">${suggestions(raw, advice, me)}${newsHTML(me, st)}</div>
      ${rosterHTML(raw, me, feed, week)}</div></div>`;
  if (html === st.html && st.el.querySelector('.mt-wrap')) return;
  st.html = html;
  const focused = st.el.contains(document.activeElement) && document.activeElement;
  const attr = ['data-mt-go', 'data-news-id', 'data-news-toggle', 'data-news-retry'].find(a => focused && focused.hasAttribute(a));
  st.el.innerHTML = html;
  if (attr) st.el.querySelector(`[${attr}="${CSS.escape(focused.getAttribute(attr))}"]`)?.focus({preventScroll: true});
}

function refresh(st) {
  const raw = season(), week = weekOf(raw);
  const key = raw?.inProgress && week && data.me() ? raw.year + '-' + week : null;
  if (key !== st.key) {
    st.stop?.(); st.stop = null; st.feed = null; st.key = key;
    if (key) st.stop = nfl.watch(raw.year, week, feed => {
      if (st.key !== key || !st.ctx.visible) return;
      st.feed = feed;
      paint(st);
    });
  }
  paint(st);
}

async function fetchNews(st, force = false) {
  if (st.loading || !data.me()) return;
  st.loading = true;
  try { await loadNews({force}); st.newsError = false; }
  catch { st.newsError = true; }
  finally { st.loading = false; }
  if (ST.get(st.ctx) === st && st.ctx.visible) paint(st);
}

export default {
  id: 'my-team', title: 'My team',
  mount(el, ctx) {
    const st = {el, ctx, key: null, feed: null, me: null, expanded: false, loading: false};
    ST.set(ctx, st);
    paint(st);
    el.addEventListener('click', e => {
      const go = e.target.closest('[data-mt-go]');
      if (go) {
        el.querySelector('.mt-' + go.dataset.mtGo)?.scrollIntoView({block: 'start', behavior: ui.RM ? 'instant' : 'smooth'});
        return;
      }
      const me = data.me();
      if (!me || me !== st.me) return;
      const article = e.target.closest('[data-news-id]');
      if (article) {
        markRead(me, [article.dataset.newsId]);
        // Let the browser follow the original external link before replacing it.
        setTimeout(() => { if (ST.get(ctx) === st) paint(st); }, 0);
      } else if (e.target.closest('[data-read-all]')) {
        markRead(me, newsFor(me).items.map(item => item.id));
        paint(st);
      } else if (e.target.closest('[data-news-toggle]')) {
        st.expanded = !st.expanded; paint(st);
      } else if (e.target.closest('[data-news-retry]')) fetchNews(st, true);
    });
    st.network = () => { if (ctx.visible) { refresh(st); if (navigator.onLine) fetchNews(st); } };
    window.addEventListener('online', st.network);
    window.addEventListener('offline', st.network);
    ctx.timer(() => refresh(st), 30000);
    ctx.timer(() => { fetchNews(st); data.reload().catch(() => {}); }, 180000);
  },
  update(ctx) {
    const st = ST.get(ctx);
    if (st && ctx.visible) { refresh(st); if (ctx.reason === 'me') fetchNews(st); }
  },
  onShow(ctx) { const st = ST.get(ctx); if (st) { refresh(st); fetchNews(st); } },
  onHide(ctx) {
    const st = ST.get(ctx);
    if (st) { st.stop?.(); st.stop = null; st.key = null; st.feed = null; }
  },
  unmount(el, ctx) {
    const st = ST.get(ctx);
    if (!st) return;
    st.stop?.();
    window.removeEventListener('online', st.network);
    window.removeEventListener('offline', st.network);
    ST.delete(ctx);
  }
};
