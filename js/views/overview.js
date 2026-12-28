import * as data from '../core/data.js';
import * as ui from '../core/ui.js';
import * as week from '../core/week.js';
import * as lay from '../core/lay.js';
import {youButtonHTML} from './you.js';

import {loadNews, newsFor} from '../core/team-updates.js';

const esc = data.esc;
const ST = new WeakMap();
const link = (path, label, cls = '') => `<a class="fh-link ${cls}" href="#${path}">${esc(label)} ${ui.icon('chevron-right', {size: 16})}</a>`;
const panel = (title, action, body, cls = '') => `<section class="fh-panel ${cls}"><header class="fh-panel-head"><h2>${esc(title)}</h2>${action}</header>${body}</section>`;
const current = () => data.SEASONS.find(s => s.live) || data.SEASONS[0];

function content(legs = null, error = null) {
  const s = current();
  if (!s) return ui.empty({title: 'Your league is getting ready', body: 'Season data will appear after the next Yahoo sync.'});
  const raw = data.DATA.seasons.find(x => x.year === s.year);
  const c = week.current();
  const me = data.me(), mine = s.table.find(r => r.id === me);
  const latest = Math.max(0, ...s.games.map(g => g.week));
  const wk = s.live ? (raw.currentWeek || c?.week) : latest;
  const results = s.games.filter(g => g.week === wk);
  const owns = g => me && (g.a === me || g.b === me);
  const games = (c?.week === wk && c?.games?.length ? c.games : results).slice().sort((a,b) => Number(owns(b)) - Number(owns(a)));
  const synced = raw.syncedAt || raw.rosters?.at;
  const syncText = synced ? new Date(synced.includes('Z') || /[+-]\d\d:\d\d$/.test(synced) ? synced : synced + '-05:00').toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : null;
  const standingRows = s.table.map((r, i) => `<tr${r.id === me ? ' class="is-you"' : ''}><td>${i + 1}</td><th scope="row"><a href="#/managers/${esc(r.id)}"><b>${esc(data.teamIn(s, r.id))}</b><span>${esc(data.name(r.id))}${r.id === me ? ' · You' : ''}</span></a></th><td>${esc(data.recStr(r.w, r.l, r.t))}</td><td>${data.fmt(r.pf)}</td></tr>`).join('');
  const matchups = games.map(g => {
    const fin = s.games.find(x => x.week === wk && ((x.a === g.a && x.b === g.b) || (x.a === g.b && x.b === g.a)));
    const up = raw.schedule?.find(x => x.week === wk && [x.a,x.b].includes(g.a) && [x.a,x.b].includes(g.b));
    const score = id => {
      const pts = fin ? (fin.a === id ? fin.sa : fin.sb) : (up?.a === id ? up.pa : up?.pb);
      return Number.isFinite(pts) ? data.fmt(pts) : '—';
    };
    const label = fin ? 'Final' : Number.isFinite(up?.pa) ? 'Projected' : 'Scheduled';
    const ids = g.b === me ? [g.b, g.a] : [g.a, g.b];
    return `<a href="#/live" class="fh-match${owns(g) ? ' is-you' : ''}">
      <span class="fh-match-label">${owns(g) ? '<b>Yours</b> · ' : ''}${label}</span>
      ${ids.map(id => `<span class="fh-match-side">${ui.avatar(id,{size:28})}<span>${esc(data.name(id))}</span><b>${score(id)}</b></span>`).join('')}</a>`;
  }).join('');
  const facts = data.FACTS.slice(0, 3).map(f => `<div class="fh-fact"><span>${esc(f.label)}</span><strong>${esc(f.val)}${f.unit ? ` <small>${esc(f.unit)}</small>` : ''}</strong><p>${esc(f.detail)}</p></div>`).join('');
  const myLeg = legs?.find(l => l.by === me);
  const parlay = c ? `<p class="fh-eyebrow">Week ${c.week} · ${lay.isClosed(c.year, c.week) ? 'Entries closed' : 'Accepting legs'}</p><p class="fh-parlay-count">${legs === null || error ? '—' : legs.length}<span> / ${data.ids.length} legs submitted</span></p><p class="fh-muted">${error ? 'Live submissions are unavailable. Open the parlay to retry.' : myLeg ? `Your leg: ${esc(myLeg.bet)}` : me ? 'Your leg is not submitted yet.' : 'Choose your profile to submit your leg.'}</p>${link('/lay', myLeg ? 'View the slip' : 'Open weekly parlay', 'fh-button')}` : `<p class="fh-muted">${s.live ? 'Waiting for the next schedule from Yahoo. Saved slips remain available below.' : 'The season is complete. Every saved slip and manager record is available in the parlay archive.'}</p>${link('/lay', 'View parlay history', 'fh-button')}`;
  const completed = data.DONE.slice(0, 4).map(x => `<a class="fh-archive" href="#/league/seasons?y=${x.year}"><b>${x.year}</b><span>${x.champion ? esc(data.name(x.champion)) + ' · Champion' : 'Season archive'}</span>${ui.icon('chevron-right', {size: 16})}</a>`).join('');
  const unread = newsFor(me).items.filter(x => !x.read);
  const team = me ? `<a href="#/my-team" data-team-home>
    <div class="fh-personal"><div><span>My team</span><strong>${esc(data.teamIn(s, me))}</strong></div>
    <div class="fh-record">${mine ? `<strong>${esc(data.recStr(mine.w,mine.l,mine.t))}</strong><small>${ui.ordinal(mine.seed)} place</small>` : ''}</div></div>
    <div class="fh-lineup">${ui.icon('football',{size:18})} Lineup &amp; player news ${unread.length ? `<span class="mt-unread" aria-label="${unread.length} unread">${unread.length}</span>` : ''}${ui.icon('chevron-right',{size:18})}</div>
    ${unread.length ? `<p>${esc(unread[0].title)}</p>` : ''}</a>` :
    `<button type="button" data-team-home data-you><strong>Choose your team</strong><small>See your lineup, matchup and player news.</small>${ui.icon('chevron-right',{size:20})}</button>`;
  return `<div class="fh-season-bar"><span>${s.year} season <b>${s.live ? (wk ? `Week ${wk}` : 'Awaiting schedule') : 'Complete'}</b></span>${link('/league/seasons', 'Season archive')}</div>
    <div class="fh-summary">${team}<div><span>League leader</span><strong>${s.table[0] ? esc(data.name(s.table[0].id)) : '—'}</strong><small>${s.table[0] ? data.recStr(s.table[0].w,s.table[0].l,s.table[0].t) : 'No results yet'}</small></div><div><span>League history</span><strong>${data.span.seasons} seasons</strong><small>${data.GAMES.length.toLocaleString()} matchups</small></div></div>
    <div class="fh-columns"><div class="fh-main">${panel(wk ? `Week ${wk} matchups` : 'Matchups',link('/live','All scores'),`<div class="fh-match-grid">${matchups || '<p class="fh-muted">Waiting for the next schedule from Yahoo.</p>'}</div><p class="fh-source">Yahoo projections and finals. See Scores for live estimates and lineups.</p>`)}${panel('Season standings',link('/league/standings','Full standings'),`<div class="fh-table-scroll"><table class="fh-table"><thead><tr><th scope="col">#</th><th scope="col">Team</th><th scope="col">W–L–T</th><th scope="col">Points for</th></tr></thead><tbody>${standingRows}</tbody></table></div>`)}${panel('League records',link('/league/records','All records'),`<div class="fh-facts">${facts}</div>`)}</div><aside class="fh-aside">${panel('The weekly parlay','',parlay,'fh-parlay')}${panel('Around the league','',`<div class="fh-shortcuts">${link('/matchup','Matchup of the Week')}${link('/draft','Draft & transactions')}${link('/puzzles/daily','Weekly trivia')}${link('/puzzles/media','Media Room')}</div>`)}${panel('Past seasons',link('/league/seasons','All seasons'),completed || '<p class="fh-muted">Completed seasons will appear here automatically.</p>')}<p class="fh-source">${syncText ? `Roster data updated ${esc(syncText)}.` : 'League data provided by Yahoo.'} ${navigator.onLine === false ? 'Offline · showing saved data.' : 'Yahoo finals are authoritative.'}</p></aside></div>`;
}

export default {
  id: 'overview', title: 'Home',
  render() { return ui.largeTitle({eyebrow: data.DATA?.league?.name || 'Fantasy football', title: 'League overview', trailing: youButtonHTML()}) + '<div class="fh-overview">' + content() + '</div>'; },
  mount(el, ctx) {
    const st = {el, legs: null, error: null, stop: null, key: null}; ST.set(ctx, st);
    const paint = () => {
      if (ST.get(ctx) !== st) return;
      const html = content(st.legs, st.error);
      if (st.html === html) return;
      const root = el.querySelector('.fh-overview');
      const focus = root.contains(document.activeElement) ? [...root.querySelectorAll('a,button')].indexOf(document.activeElement) : -1;
      root.innerHTML = st.html = html;
      if (focus >= 0) root.querySelectorAll('a,button')[focus]?.focus({preventScroll:true});
    };
    st.refresh = () => {
      const c = week.current(), key = c?.key || null;
      if (key !== st.key) {
        st.stop?.(); st.key = key; st.legs = st.error = null;
        if (c) st.stop = lay.subscribe(c.year,c.week,(legs,error) => {
          if (st.key === key) { st.legs=legs; st.error=error; paint(); }
        });
      }
      paint();
      if (data.me()) loadNews().then(paint);
    };
    st.refresh();
    ctx.timer(() => { data.reload().catch(() => {}); st.refresh(); }, 180000);
  },
  update(ctx) { ST.get(ctx)?.refresh(); },
  onShow(ctx) { ST.get(ctx)?.refresh(); },
  unmount(el,ctx) { ST.get(ctx)?.stop?.(); ST.delete(ctx); }
};
