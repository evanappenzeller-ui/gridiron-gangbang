// Analytical League sections. The URL is the filter state, including on reload.
import * as data from '../core/data.js';

const {esc, fmt, recStr} = data;
const name = id => esc(data.name(id));
const managers = () => data.ids.map(id => [id, data.name(id)]);
const years = () => data.SEASONS.map(s => [s.year, s.year]);
const path = query => '/league/standings?' + new URLSearchParams(query);
const empty = label => `<p class="ex-note">${esc(label)}</p>`;

function field(key, label, items, value) {
  return `<label class="ex-${key}">${label}<select name="${key}">${items.map(([id, text]) =>
    `<option value="${esc(id)}"${String(value) === String(id) ? ' selected' : ''}>${esc(text)}</option>`
  ).join('')}</select></label>`;
}
function filters(content) {
  return `<form class="ex-filters" aria-label="Filter results">${content}</form>`;
}

function gameLink(g) {
  return '#/overview?' + new URLSearchParams({year:g.year, week:g.week, match:[g.a, g.b].join('|')});
}
function gamesHTML(games, first) {
  if (!games.length) return empty('No games match these filters.');
  const rows = games.map(g => {
    const a = first || (g.tie ? g.a : g.win), b = a === g.a ? g.b : g.a;
    const line = id => `<span class="ex-side${!g.tie && g.win === id ? ' is-win' : ''}"><span>${name(id)}</span>
      <b>${fmt(g.a === id ? g.sa : g.sb)}</b></span>`;
    return `<a class="ex-game" href="${esc(gameLink(g))}">
      <span class="ex-week">${g.year} · W${g.week}${g.reg ? '' : `<small>${esc(data.ROUND[g.type])}</small>`}</span>
      <span>${line(a)}${line(b)}</span>
      <span class="ex-margin">${g.tie ? 'Tie' : fmt(g.margin)}</span><span aria-hidden="true">›</span></a>`;
  });
  return `<div class="ex-game ex-head"><span>Week</span><span>Matchup</span><span>Margin</span></div>${rows.join('')}`;
}

function rivalries(q) {
  if (data.ids.length < 2) return empty('Two managers are needed for a rivalry.');
  const a = data.ids.includes(q.a) ? q.a : data.me() || data.ids[0];
  const b = data.ids.includes(q.b) && q.b !== a ? q.b : data.defaultOpponent(a);
  const scope = ['all','playoffs'].includes(q.scope) ? q.scope : 'regular';
  const games = data.h2hC(a,b).games.filter(g=>scope==='all'||(scope==='regular'?g.reg:g.playoff));
  const r = {games,aw:0,bw:0,t:0,ap:0,bp:0,streak:{who:null,n:0}};
  for (const g of games) {
    r.ap+=g.my; r.bp+=g.their;
    r[g.tie?'t':g.win===a?'aw':'bw']++;
    const winner=g.tie?null:g.win;
    r.streak.n=winner ? (winner===r.streak.who ? r.streak.n+1 : 1) : 0;
    r.streak.who=winner;
  }
  const delta = Math.round((r.ap - r.bp) * 100) / 100;
  const controls = filters(field('a','Manager', managers(), a)
    + field('b','Opponent', managers().filter(([id]) => id !== a), b)
    + field('scope','Games', [['regular','Regular season'],['playoffs','Playoffs'],['all','All games']], scope));
  if (!r.games.length) return controls + empty('No meetings for these managers in this selection.');
  const lead = delta === 0 ? 'Level on total points'
    : `${name(delta > 0 ? a : b)} leads by <strong>${fmt(Math.abs(delta))}</strong> points`;
  const streak = r.streak.n >= 2 ? ` · ${name(r.streak.who)} has won ${r.streak.n} straight` : '';
  return controls + `<div class="ex-series"><span>${name(a)}<small>${fmt(r.ap)} pts</small></span>
    <strong>${recStr(r.aw, r.bw, r.t)}<small>Series</small></strong>
    <span>${name(b)}<small>${fmt(r.bp)} pts</small></span></div>
    <p class="ex-story">${lead}${streak}.</p>
    <h2>Meetings <small>${r.games.length}</small></h2>` + gamesHTML([...r.games].reverse(), a);
}

// Only compare full regular-season fields. A partial week can still supply
// individual matchup records, but cannot establish a league-wide rank.
function fullField(season, games) {
  const scores = games.flatMap(g => [[g.a, g.sa], [g.b, g.sb]]);
  const size = Math.max(season.table.length, Object.keys(season.teams).length);
  return scores.length === size && new Set(scores.map(v => v[0])).size === size ? scores : null;
}
const QUESTIONS = [
  ['second','Who lost with the second-best score?'],
  ['loss','Who scored the most in a loss?'],
  ['close','Which games were closest?'],
  ['low','Who won with the fewest points?'],
  ['high','Who scored the most in a win?'],
  ['combined','Which games had the most total points?'],
  ['margin','What were the biggest blowouts?']
];
function finder(q) {
  const key = QUESTIONS.some(([k]) => k === q.q) ? q.q : 'second';
  const year = data.seasonByYear(q.y)?.year || '';
  const m = data.ids.includes(q.m) ? q.m : '';
  const isLoss = key === 'second' || key === 'loss', isWin = key === 'low' || key === 'high';
  const controls = filters(field('q','Record finder', QUESTIONS, key)
    + field('y','Season', [['','All years'], ...years()], year)
    + field('m',isLoss ? 'Losing manager' : isWin ? 'Winning manager' : 'Manager', [['','Everyone'], ...managers()], m));
  const games = data.GAMES.filter(g => {
    if (!g.reg || (year && g.year !== year)) return false;
    if ((isLoss || isWin) && g.tie) return false;
    if (m && (isLoss ? g.lose !== m : isWin ? g.win !== m : g.a !== m && g.b !== m)) return false;
    if (key !== 'second') return true;
    const s = data.seasonByYear(g.year);
    const scores = fullField(s, s.games.filter(x => x.reg && x.week === g.week));
    return scores && scores.filter(([,n]) => n > g.ls).length === 1;
  });
  const rank = g => ({second:g.ls, loss:g.ls, close:-g.margin, low:-g.ws, high:g.ws,
    combined:g.sa + g.sb, margin:g.margin})[key];
  games.sort((a, b) => Math.round((rank(b) - rank(a)) * 100) || b.year - a.year || b.week - a.week);
  const limit = 20;
  return controls + `<h2>Regular season <small>${games.length > limit ? 'Top 20 of ' : ''}${games.length} game${games.length === 1 ? '' : 's'}</small></h2>`
    + gamesHTML(games.slice(0, limit));
}

// The standings include all recorded games. Luck compares actual wins with
// expected wins against a random opponent, using only complete weekly fields.
function standings(s, through) {
  const byId = new Map(), reg = s.games.filter(g => g.reg && g.week <= through);
  for (const week of new Set(reg.map(g => g.week))) {
    const games = reg.filter(g => g.week === week);
    const field = fullField(s, games);
    for (const g of games) {
      for (const [id, score] of [[g.a,g.sa], [g.b,g.sb]]) {
        const row = byId.get(id) || {id, w:0, l:0, t:0, pf:0, expected:0, actual:0, weeks:0};
        byId.set(id, row);
        row.pf += score;
        row[g.tie ? 't' : g.win === id ? 'w' : 'l']++;
        if (!field) continue;
        const wins = field.reduce((sum, [other,n]) =>
          sum + (id === other ? 0 : n === score ? 0.5 : n < score ? 1 : 0), 0);
        row.expected += wins / (field.length - 1);
        row.actual += g.tie ? 0.5 : g.win === id ? 1 : 0;
        row.weeks++;
      }
    }
  }
  const rows = [...byId.values()].sort((a,b) => b.w + b.t/2 - a.w - a.t/2 || b.pf - a.pf);
  if (!rows.length) return '';
  const week = Math.max(...reg.map(g => g.week));
  return `<section><h2>Standings <small>Through Week ${week}</small></h2>
    <table class="ex-table"><thead><tr><th>#</th><th>Manager</th><th>Record</th><th>PF</th>
    <th><abbr title="Expected wins">xW</abbr></th><th>Luck</th></tr></thead>
    <tbody>${rows.map((r,i) => {
      const diff = Math.round((r.actual - r.expected)*10)/10;
      const sign = diff > 0 ? '+' : '';
      return `<tr${r.id === data.me() ? ' class="is-me"' : ''}><td>${i+1}</td>
        <th scope="row"><a href="#/managers/${encodeURIComponent(r.id)}">${name(r.id)}</a></th>
        <td>${recStr(r.w,r.l,r.t)}</td><td>${fmt(r.pf)}</td>
        <td>${r.weeks ? r.expected.toFixed(1) : '—'}</td>
        <td>${r.weeks ? sign + diff.toFixed(1) : '—'}</td></tr>`;
    }).join('')}</tbody></table>
    <p class="ex-note">Expected wins (xW) compare each score with every possible opponent that week.
    Luck is actual wins minus xW. Ties count as half a win. Both use complete regular-season weeks.</p></section>`;
}
function rewind(q) {
  const s = data.seasonByYear(q.y) || data.SEASONS.find(x => x.games.length) || data.SEASONS[0];
  if (!s) return empty('No seasons yet.');
  const weeks = [...new Set(s.games.map(g => g.week))].sort((a,b) => a - b);
  const w = weeks.includes(+q.w) ? +q.w : weeks.at(-1);
  const controls = filters(field('y','Season', years(), s.year)
    + (w ? field('w','Week', weeks.map(n => [n, 'Week ' + n]), w) : ''));
  if (!w) return controls + empty('No final scores for this season yet.');
  return controls + `<div class="ex-rewind"><section><h2>Week ${w} results</h2>
    ${gamesHTML(s.games.filter(g => g.week === w))}</section>${standings(s, w)}</div>`;
}

export function render(ctx) {
  const q = ctx.query || {};
  const content = q.explore === 'rivalries' ? rivalries(q) : q.explore === 'finder' ? finder(q) : rewind(q);
  return `<div class="ex-view">${content}</div>`;
}
const mounted = new WeakMap();
export function mount(el, ctx) {
  const onChange = e => {
    if (!e.target.matches('.ex-filters select')) return;
    const fields = Object.fromEntries(new FormData(e.target.form));
    // If the new manager is the current opponent, keep the same pair but swap sides.
    if (fields.a && fields.a === fields.b) fields.b = e.target.querySelector('[selected]').value;
    ctx.replace(path({explore:ctx.query.explore, ...fields}));
  };
  el.addEventListener('change', onChange);
  mounted.set(ctx, {el, onChange});
}
export function params(ctx) {
  const {el} = mounted.get(ctx);
  const focused = document.activeElement;
  const key = el.contains(focused) && focused.name;
  el.innerHTML = render(ctx);
  if (key) el.querySelector(`select[name="${key}"]`)?.focus({preventScroll:true});
}
export const me = params;
export function unmount(el, ctx) {
  const st = mounted.get(ctx);
  if (st) el.removeEventListener('change', st.onChange);
  mounted.delete(ctx);
}
