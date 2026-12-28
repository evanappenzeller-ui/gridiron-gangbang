import * as data from '../core/data.js';
import * as ui from '../core/ui.js';
import * as week from '../core/week.js';
import * as lay from '../core/lay.js';
import {youButtonHTML} from './you.js';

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
  const wk = c?.week || latest;
  const results = s.games.filter(g => g.week === latest);
  const games = c?.games?.length ? c.games : results;
  const synced = raw.syncedAt || raw.rosters?.at;
  const syncText = synced ? new Date(synced.includes('Z') || /[+-]\d\d:\d\d$/.test(synced) ? synced : synced + '-05:00').toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : null;
  const standingRows = s.table.map((r, i) => `<tr${r.id === me ? ' class="is-you"' : ''}><td>${i + 1}</td><th scope="row"><a href="#/managers/${esc(r.id)}"><b>${esc(data.teamIn(s, r.id))}</b><span>${esc(data.name(r.id))}${r.id === me ? ' · You' : ''}</span></a></th><td>${esc(data.recStr(r.w, r.l, r.t))}</td><td>${data.fmt(r.pf)}</td></tr>`).join('');
  const matchups = games.map(g => {
    const fin = s.games.find(x => x.week === wk && ((x.a === g.a && x.b === g.b) || (x.a === g.b && x.b === g.a)));
    const score = id => fin ? data.fmt(fin.a === id ? fin.sa : fin.sb) : '—';
    return `<a href="#/live" class="fh-match${[g.a, g.b].includes(me) ? ' is-you' : ''}"><span class="fh-match-label">${fin ? 'Final' : 'Upcoming / live in Scores'}${[g.a, g.b].includes(me) ? ' · Your matchup' : ''}</span>${[g.a, g.b].map(id => `<span class="fh-match-side">${ui.avatar(id, {size: 28})}<span>${esc(data.name(id))}</span><b>${score(id)}</b></span>`).join('')}</a>`;
  }).join('');
  const facts = data.FACTS.slice(0, 3).map(f => `<div class="fh-fact"><span>${esc(f.label)}</span><strong>${esc(f.val)}${f.unit ? ` <small>${esc(f.unit)}</small>` : ''}</strong><p>${esc(f.detail)}</p></div>`).join('');
  const myLeg = legs?.find(l => l.by === me);
  const parlay = c ? `<p class="fh-eyebrow">Week ${wk} · ${lay.isClosed(c.year, c.week) ? 'Entries closed' : 'Accepting legs'}</p><p class="fh-parlay-count">${legs === null ? '—' : legs.length}<span> / ${data.ids.length} legs submitted</span></p><p class="fh-muted">${error ? 'Live submissions are unavailable. Open the parlay to retry.' : myLeg ? `Your leg: ${esc(myLeg.bet)}` : me ? 'Your leg is not submitted yet.' : 'Choose your profile to submit your leg.'}</p>${link('/lay', myLeg ? 'View the slip' : 'Open weekly parlay', 'fh-button')}` : `<p class="fh-muted">${s.live ? 'Waiting for the next schedule from Yahoo. Saved slips remain available below.' : 'The season is complete. Every saved slip and manager record is available in the parlay archive.'}</p>${link('/lay', 'View parlay history', 'fh-button')}`;
  const completed = data.DONE.slice(0, 4).map(x => `<a class="fh-archive" href="#/league/seasons?y=${x.year}"><b>${x.year}</b><span>${x.champion ? esc(data.name(x.champion)) + ' · Champion' : 'Season archive'}</span>${ui.icon('chevron-right', {size: 16})}</a>`).join('');
  return `<div class="fh-season-bar"><span>${s.year} season <b>${s.live ? `Week ${wk}` : 'Complete'}</b></span>${link('/league/seasons', 'Season archive')}</div>
    <div class="fh-summary"><div><span>Your team</span><strong>${me ? esc(data.teamIn(s, me)) : 'Welcome to the league'}</strong><small>${mine ? `${mine.seed}${['st','nd','rd'][mine.seed-1] || 'th'} place · ${data.recStr(mine.w,mine.l,mine.t)}` : 'Select your profile using the avatar above'}</small></div><div><span>League leader</span><strong>${esc(s.table[0] ? data.name(s.table[0].id) : '—')}</strong><small>${s.table[0] ? data.recStr(s.table[0].w,s.table[0].l,s.table[0].t) : 'No results yet'}</small></div><div><span>League history</span><strong>${data.span.seasons} seasons</strong><small>${data.GAMES.length.toLocaleString()} recorded matchups</small></div></div>
    <div class="fh-columns"><div class="fh-main">${panel(`Week ${wk} matchups`,link('/live','All scores'),`<div class="fh-match-grid">${matchups || '<p class="fh-muted">Waiting for the next schedule from Yahoo.</p>'}</div><p class="fh-source">Final scores from Yahoo. Open Scores for live estimates and lineups.</p>`)}${panel('Season standings',link('/league/standings','Full standings'),`<div class="fh-table-scroll"><table class="fh-table"><thead><tr><th scope="col">#</th><th scope="col">Team</th><th scope="col">W–L–T</th><th scope="col">Points for</th></tr></thead><tbody>${standingRows}</tbody></table></div>`)}${panel('League records',link('/league/records','All records'),`<div class="fh-facts">${facts}</div>`)}</div><aside class="fh-aside">${panel('The weekly parlay','',parlay,'fh-parlay')}${panel('Around the league','',`<div class="fh-shortcuts">${link('/matchup','Matchup of the Week')}${link('/draft','Draft & transactions')}${link('/puzzles/daily','Weekly trivia')}${link('/puzzles/media','Media Room')}</div>`)}${panel('Past seasons',link('/league/seasons','All seasons'),completed || '<p class="fh-muted">Completed seasons will appear here automatically.</p>')}<p class="fh-source">${syncText ? `Roster data updated ${esc(syncText)}.` : 'League data provided by Yahoo.'} ${navigator.onLine === false ? 'Offline · showing saved data.' : 'Yahoo finals are authoritative.'}</p></aside></div>`;
}

export default {
  id: 'overview', title: 'Home',
  render() { return ui.largeTitle({eyebrow: data.DATA?.league?.name || 'Fantasy football', title: 'League overview', trailing: youButtonHTML()}) + '<div class="fh-overview">' + content() + '</div>'; },
  mount(el, ctx) {
    const st = {el, legs: null, error: null, stop: null, key: null}; ST.set(ctx, st);
    const refresh = () => { if (ST.get(ctx) !== st) return; const c = week.current(), key = c?.key || null; if (key !== st.key) { st.stop?.(); st.key = key; st.legs = null; if (c) st.stop = lay.subscribe(c.year,c.week,(legs,error) => {st.legs=legs;st.error=error;el.querySelector('.fh-overview').innerHTML=content(legs,error);}); } el.querySelector('.fh-overview').innerHTML=content(st.legs,st.error); };
    st.refresh=refresh; refresh(); ctx.timer(() => data.reload().catch(() => {}),180000);
  },
  update(ctx) { ST.get(ctx)?.refresh(); }, onShow(ctx) { ST.get(ctx)?.refresh(); },
  unmount(el,ctx) {ST.get(ctx)?.stop?.(); ST.delete(ctx);}
};
