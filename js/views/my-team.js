import * as data from '../core/data.js';
import * as ui from '../core/ui.js';
import {current} from '../core/week.js';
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
  const record = row ? `<a href="#/managers/${esc(me)}">${data.recStr(row.w, row.l, row.t)} · ${ui.ordinal(row.seed)} in regular season ${arrow()}</a>` : '';
  const cur = raw.inProgress && current();
  const game = cur?.year === raw.year && cur.week === week && cur.games.find(g => g.a === me || g.b === me);
  const vs = game && (game.a === me ? game.b : game.a);
  const match = game && raw.schedule?.find(g => g.week === week && (g.a === me || g.b === me));
  const pts = match && (match.a === me ? [match.pa, match.pb] : [match.pb, match.pa]);
  const score = pts && pts.every(Number.isFinite) ? ' · Projected ' + pts.map(p => data.fmt(p)).join(' – ') : '';
  const matchup = game ? `<a href="#/live?match=${encodeURIComponent(game.key)}">vs ${esc(data.name(vs))}${score} ${arrow()}</a>` : '';
  return ui.largeTitle({
    eyebrow: `My team · ${raw.year}${!raw.inProgress ? ' · Final roster' : week ? ' · Week ' + week : ''}`,
    title: data.teamIn(s, me), trailing: youButtonHTML(),
    subtitle: ui.raw(record + matchup)
  });
}

function yahoo(raw, me, cls = 'mt-yahoo') {
  const league = raw.yahoo?.league, team = raw.yahoo?.teams?.[me];
  if (!raw.inProgress || raw.archivedAt) return '';
  if (!/^\d+$/.test(league) || !/^\d+$/.test(team)) {
    return `<a class="${cls}" href="https://football.fantasysports.yahoo.com/" target="_blank" rel="noopener noreferrer">Open Yahoo ${arrow()}</a>`;
  }
  return `<a class="${cls}" href="https://football.fantasysports.yahoo.com/f1/${league}/${team}/team"
    target="_blank" rel="noopener noreferrer">Edit in Yahoo ${arrow()}</a>`;
}

function suggestions({moves, message, warnings}, status) {
  const swaps = moves.map(m => `<button type="button" data-start="${esc(m.start)}" data-mt-sit="${esc(m.sit)}">
    <span>Start <strong>${esc(m.start)}</strong> over ${esc(m.sit)}</span>
    <b>+${m.gain.toFixed(1)} pts ${arrow()}</b></button>`).join('');
  return `<section class="mt-advice" aria-label="Start or sit">
    ${swaps || `<p role="status" class="mt-copy">${esc(status || message)}</p>`}
    ${warnings.length ? `<p class="mt-warnings">${esc(warnings.join(' '))}</p>` : ''}
  </section>`;
}

function article(item) {
  return `<a class="mt-article${item.read ? '' : ' is-new'}" href="${esc(item.url)}"
    data-news-id="${esc(item.id)}" target="_blank" rel="noopener noreferrer">
    <span class="mt-byline">${esc(item.source)}${stamp(item.at)}${item.read ? '' : '<i>New</i>'}</span>
    <strong>${esc(item.title)}${item.players.some(n => item.title.includes(n)) ? '' : `<small>${esc(item.players.join(' · '))}</small>`}</strong>${arrow()}</a>`;
}

function newsHTML({items, checkedAt, error}, st) {
  const n = items.filter(item => !item.read).length;
  const action = n ? '<button type="button" data-read-all>Mark all read</button>' : '';
  const empty = error || st.newsError ? 'Player news is unavailable.' :
    st.loading ? 'Checking for updates…' : 'No recent headlines for your roster.';
  const more = items.length > 4 ? `<button type="button" data-news-toggle aria-expanded="${st.expanded}">${st.expanded ? 'Show fewer stories' : 'Show all ' + items.length + ' stories'}</button>` : '';
  return `<section class="mt-news">${heading('Player news', badge(n), action)}
    ${items.length ? (st.expanded ? items : items.slice(0, 4)).map(article).join('') : `<p class="mt-copy">${empty}</p>`}
    ${more}
    ${checkedAt ? `<p class="mt-note">${error || st.newsError ? 'Showing saved news' : 'Last checked'}${stamp(checkedAt)}</p>` : ''}
    ${error || st.newsError ? '<button type="button" data-news-retry>Retry news</button>' : ''}
    </section>`;
}

const espnTeam = t => ({WAS: 'WSH', JAC: 'JAX', LA: 'LAR'})[t] || t;
const flex = {'W/R/T': ['WR','RB','TE'], 'W/R': ['WR','RB'], 'W/T': ['WR','TE'], 'Q/W/R/T': ['QB','RB','WR','TE']};
const label = slot => slot === 'W/R/T' ? 'FLEX' : slot;

// Use the same lock, availability and projection checks as the whole lineup.
// A single alternative does not change any other slot or the saved Yahoo roster.
function compare(raw, me, feed, player, bench, move, now) {
  const ro = raw.rosters;
  const options = bench.filter(b => b.fits.includes(player.slot) ||
    flex[player.slot]?.some(pos => b.fits.includes(pos)));
  if (!options.length && !move) return '<p class="mt-copy">No bench players eligible for this slot.</p>';
  const matches = options.map(b => {
    const pair = {...raw, rosters: {...ro, teams: {[me]: [player.row, b.row]}}};
    const check = lineupAdvice(pair, me, feed, now);
    const gain = check.moves[0]?.gain;
    const result = gain ? `<b>+${gain.toFixed(1)} pts</b>` :
      check.state === 'ready' ? 'No gain' : b.issue || player.issue || 'Unavailable';
    return `<div class="mt-option" data-option="${esc(b.name)}">
      <span>${esc(b.name)}${b.flag}<small>${esc(b.detail)}</small></span>
      <span>${b.proj}<small>${result}</small></span></div>`;
  }).join('');
  const reason = move ? `<p class="mt-explain">Start ${esc(move.start)} at ${esc(move.slot)}. ${esc(move.reason)}</p>` : '';
  return `${reason}${matches ? `<h4>Bench · ${esc(label(player.slot))}<span>PPR proj.</span></h4>${matches}` : ''}
    ${move || !player.issue ? yahoo(raw, me, 'mt-edit') : ''}`;
}

function rosterHTML(raw, me, feed, week, st, news, advice, now) {
  const ro = raw.rosters;
  const rows = ro?.teams?.[me] || [];
  const current = raw.inProgress && !raw.archivedAt && Number(ro?.week) === week && advice.state !== 'offseason';
  const pp = current && Number(raw.proj?.week) === week ? raw.proj.teams?.[me] : null;
  const games = current && !feed?.stale && !feed?.error && feed?.week === week && feed?.year === raw.year ? feed.games || [] : [];
  const byTeam = new Map();
  for (const g of games) {
    byTeam.set(g.home.abbr, {g, opp: 'vs ' + g.away.abbr});
    byTeam.set(g.away.abbr, {g, opp: '@ ' + g.home.abbr});
  }
  const players = rows.map(row => {
    const [name, pos, team, slot] = row;
    const status = ro.status?.[me]?.[name] || '';
    const bye = current && Number(ro.byes?.[me]?.[name]) === week;
    const {g, opp} = byTeam.get(espnTeam(team)) || {};
    const tbd = g && (g.tbd || /POSTPON|CANCEL|SUSPEND/.test(g.status));
    const locked = g && !tbd && nfl.gameStarted(g, now);
    const when = !g || bye ? '' : tbd ? 'TBD' : g.final ? 'Final' : locked ? 'Locked' : shortTime(g.kickoff, true);
    const detail = [pos, team, bye ? 'Bye' : opp, when].filter(Boolean).join(' · ');
    const proj = !bye && Number.isFinite(pp?.[name]) ? pp[name].toFixed(1) : '—';
    const issue = locked ? 'Locked' : !current ? 'Inactive' : bye ? 'Bye' :
      !g || tbd ? 'Unconfirmed' : proj === '—' ? 'No projection' : '';
    const flag = status ? `<em>${esc(status)}</em>` : '';
    const eligible = ro.eligible?.[me]?.[name];
    const fits = (eligible?.length ? eligible : String(pos).split(',')).map(v => v.trim().toUpperCase());
    const stories = news.items.filter(item => item.players.includes(name));
    return {row, name, slot, detail, proj, locked, issue, flag, fits, stories};
  });
  const bench = players.filter(p => p.slot === 'BN').sort((a,b) => (parseFloat(b.proj) || 0) - (parseFloat(a.proj) || 0));
  const player = (p, starter) => {
    const {name, slot, detail, flag, proj, locked, stories} = p;
    const move = advice.moves.find(m => m.sit === name);
    const toggle = (starter && current) || stories.length;
    const show = toggle && st.open === name;
    const badgeText = stories.filter(item => !item.read).length;
    const extra = move ? `<span class="mt-gain">+${move.gain.toFixed(1)} pts</span>` : '';
    const controls = toggle ? `type="button" data-mt-player="${esc(name)}" aria-expanded="${!!show}"` : '';
    const tag = toggle ? 'button' : 'div';
    const options = show && starter && current ? compare(raw, me, feed, p, bench, move, now) : '';
    return `<div class="mt-entry" data-player="${esc(name)}">
      <${tag} class="mt-player" ${controls}>
        <b class="mt-slot">${esc(label(slot) || '—')}</b>
        <span><strong>${esc(name)}</strong>${flag}${badge(badgeText)}${extra}<small>${esc(detail)}</small></span>
        <span class="mt-points">${locked ? ui.icon('lock', {size:13, label:'Locked'}) : ''}${proj}</span>
        ${toggle ? arrow() : ''}</${tag}>
      ${show ? `<div class="mt-detail">${options}${stories.map(article).join('')}</div>` : ''}</div>`;
  };
  const group = (title, rows, starter = false) => rows.length ? `<div class="mt-group mt-${title.toLowerCase()}">
    <h3>${title}${starter && current ? '<small>Tap to compare</small>' : ''}<span>${pp ? 'PPR proj.' : ''}</span></h3>${rows.map(p => player(p, starter)).join('')}</div>` : '';
  const reserved = p => ['IR', 'IR+', 'NA'].includes(p.slot);
  return `<section class="mt-roster" aria-label="Yahoo roster">
    ${players.length ? '' : '<p class="mt-copy">No Yahoo roster is available for this team.</p>'}
    ${group('Starters', players.filter(p => p.slot && p.slot !== 'BN' && !reserved(p)), true)}
    ${group('Bench', players.filter(p => !p.slot || p.slot === 'BN'))}
    ${group('Reserve', players.filter(reserved))}
    <p class="mt-note">Yahoo roster${stamp(ro?.at)}
    ${pp ? `<br>${esc(raw.proj.src || 'Sleeper')} PPR projections${stamp(raw.proj.at)}` : ''}
    ${games.length ? '<br>NFL schedule and kickoff times from ESPN' : ''}</p></section>`;
}

function paint(st) {
  const raw = season(), me = data.me(), week = weekOf(raw);
  if (st.me !== me) { st.me = me; st.expanded = false; st.open = null; }
  if (!me || !raw) {
    st.el.innerHTML = me ? ui.empty({title: 'Waiting for league data'}) :
      '<div class="mt-guest"><h2>Choose your team</h2><button type="button" data-you>Choose a league profile</button></div>';
    st.ctx.refreshChrome?.();
    return;
  }
  const offline = navigator.onLine === false;
  const feed = offline ? null : st.feed;
  const now = Date.now(), news = newsFor(me);
  const advice = lineupAdvice(raw, me, feed, now);
  const rows = raw.rosters?.teams?.[me] || [];
  const status = offline ? 'Offline · Showing saved team data.' :
    feed?.error || feed?.stale ? 'Kickoff times are unavailable. Start / sit is paused.' : '';
  const html = `<div class="mt-wrap">${hero(raw, me, week)}
    <nav class="mt-jump" aria-label="My team sections">
      ${rows.some(r => r[3] && !['BN','IR','IR+','NA'].includes(r[3])) ? '<button type="button" data-mt-go="starters">Starters</button>' : ''}
      ${rows.some(r => !r[3] || r[3] === 'BN') ? '<button type="button" data-mt-go="bench">Bench</button>' : ''}
      <button type="button" data-mt-go="news">News ${badge(news.items.filter(item => !item.read).length)}</button>
      ${yahoo(raw, me)}
    </nav>
    <div class="mt-grid"><div>${suggestions(advice, status)}
      ${rosterHTML(raw, me, feed, week, st, news, advice, now)}</div>${newsHTML(news, st)}</div></div>`;
  if (html === st.html && st.el.querySelector('.mt-wrap')) return;
  st.html = html;
  const focused = st.el.contains(document.activeElement) && document.activeElement;
  const attr = ['data-mt-go', 'data-mt-player', 'data-mt-sit', 'data-news-id', 'data-news-toggle', 'data-news-retry'].find(a => focused && focused.hasAttribute(a));
  const scope = focused && focused.closest('.mt-detail') ? '.mt-detail ' : '';
  st.el.innerHTML = html;
  st.ctx.refreshChrome?.();
  if (attr) st.el.querySelector(`${scope}[${attr}="${CSS.escape(focused.getAttribute(attr))}"]`)?.focus({preventScroll: true});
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
      const target = e.target.closest('[data-mt-player],[data-mt-sit]');
      if (target) {
        const sit = target.dataset.mtSit;
        const name = sit || target.dataset.mtPlayer;
        st.open = !sit && st.open === name ? null : name;
        paint(st);
        if (st.open) {
          const player = el.querySelector(`[data-mt-player="${CSS.escape(name)}"]`);
          player?.focus({preventScroll:true});
          player?.parentElement.scrollIntoView({block: sit ? 'start' : 'nearest', behavior:ui.RM ? 'instant' : 'smooth'});
        }
        return;
      }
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
