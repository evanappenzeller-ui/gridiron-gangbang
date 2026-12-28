import * as data from '../core/data.js';
import * as ui from '../core/ui.js';
import * as week from '../core/week.js';
import {wrap} from '../core/stats.js';
import * as lay from '../core/lay.js';
import * as live from '../core/fantasy-live.js';
import {loadNews, newsFor} from '../core/team-updates.js';
import {youButtonHTML} from './you.js';

const ST = new WeakMap();
const {esc, fmt} = data;
const enc = encodeURIComponent;
const name = id => esc(data.name(id));
const arrow = ui.icon('chevron-right', {size: 16});
const points = n => Number.isFinite(n) ? fmt(n) : '—';
const versus = (a,b) => '/league/standings?explore=rivalries&a='+enc(a)+'&b='+enc(b);
const link = (path, text) => `<a class="sb-link" href="#${esc(path)}">${esc(text)} ${arrow}</a>`;
const title = (text, action = '') => `<div class="sb-head"><h2>${text}</h2>${action}</div>`;
const byPair = (g,key) => week.samePair(week.gameKey(g.a,g.b), key);
const option = (v,str,selected) => `<option value="${v}"${v===selected?' selected':''}>${str}</option>`;

// A deep link restores the season, week and selected game together. Only the
// current Yahoo week may use the live box scores, lineup or parlay submission.
function board(query,feed) {
  const current = data.SEASONS.find(s=>s.live) || data.SEASONS[0];
  if (!current) return null;
  const s = data.SEASONS.find(x=>x.year===Number(query.year)) || current;
  const raw = data.DATA.seasons.find(x=>x.year===s.year);
  const c = week.current();
  const now = s.live && (raw.currentWeek || (s.year===c?.year && c.week));
  const weeks = [...new Set([...s.games.map(g=>g.week), ...(now?[now]:[])])].filter(w=>w>0).sort((a,b)=>a-b);
  const wk = weeks.includes(+query.week) ? +query.week : s.live ? now || null : weeks.at(-1);
  const active = !!wk && s.live && wk===now && wk===c?.week && c.year===s.year;
  const me = data.me();
  const games = wk ? week.gamesOf(s.year,wk) : [];
  const ups = active && feed?.week===wk && live.lineups(data.DATA,s.year,wk);
  const pps = ups && live.playerProj(data.DATA,s.year,wk);
  const rows = games.map(g=>{
    const {a,b,key} = g;
    const fin = week.resultOf(s.year,wk,key);
    const plan = raw.schedule?.find(x=>x.week===wk && byPair(x,key));
    const pred = plan?.a===a ? {a:plan.pa,b:plan.pb} : {a:plan?.pb,b:plan?.pa};
    const hasPred = [pred.a,pred.b].every(Number.isFinite);
    const m = ups && !fin && live.matchup(feed,ups,a,b,hasPred?pred:null,pps);
    const liveNow = !!m?.started;
    const status = fin ? 'Final' : liveNow ? m.over?'Unofficial':feed.stale?'Last update':'Live' : hasPred?'Projected':'Scheduled';
    const side = (id,team,score) => ({id,pts: fin ? score : liveNow ? m[team].pts : pred[team],left:liveNow?m[team].left:null,proj:liveNow?m[team].proj:null});
    const sides = [side(a,'a',fin?.sa),side(b,'b',fin?.sb)];
    if (b===me) sides.reverse();
    return {key,sides,fin,liveNow,status,mine:!!me && [a,b].includes(me)};
  }).sort((a,b)=>Number(b.mine)-Number(a.mine));
  const focused = rows.find(g=>week.samePair(query.match,g.key)) || rows[0];
  return {s,raw,current,wk,weeks,active,rows,focused,me,c,now};
}

function filters({s,wk,weeks,current,now}) {
  const year = data.SEASONS.map(x=>option(x.year,x.year,s.year)).join('');
  const choices = weeks.map(w=>option(w,'Week '+w,wk)).join('');
  const reset = s!==current|| (s.live && now!==wk) ? link('/puzzles','Today') : '';
  return `<div class="sb-tools"><div><select aria-label="Season" data-season>${year}</select>
    <select aria-label="Week" data-week>${wk?'':'<option value="">Upcoming</option>'}${choices}</select></div>
    ${reset||link('/league/seasons','Season archive')}</div>`;
}

function feature(b) {
  const g = b.focused;
  if (!g) return '<p class="sb-note">Waiting for Yahoo to publish the next matchup.</p>';
  const [a,z] = g.sides;
  const gap = a.pts-z.pts;
  const detail = t => {
    const r = b.s.table.find(row=>row.id===t.id);
    if(g.liveNow && !g.fin) return t.left+' left'+(t.proj!=null?' · Proj '+fmt(t.proj):'');
    return r && b.s===b.current && b.now===b.wk ? '#'+r.seed+' · '+data.recStr(r.w,r.l,r.t) : name(t.id);
  };
  const side = t => `<a class="sb-side" href="#/managers/${enc(t.id)}">${ui.avatar(t.id,{size:44})}
    <span class="sb-name">${esc(data.teamIn(b.s,t.id))}</span><small>${detail(t)}</small>
    <strong>${points(t.pts)}</strong></a>`;
  const regular = data.GAMES.filter(h=>h.reg && byPair(h,g.key) && (h.year<b.s.year || (h.year===b.s.year && h.week<=b.wk)));
  const record = id => regular.filter(h=>!h.tie&&h.win===id).length;
  const ties = regular.filter(h=>h.tie).length;
  const series = regular.length ? data.recStr(record(a.id),record(z.id),ties) : 'First meeting';
  const outcome = !Number.isFinite(gap)?'Awaiting projections':gap===0?'Even':name(gap>0?a.id:z.id)+(g.fin?' won by ':g.liveNow?' leads by ':' favored by ')+fmt(Math.abs(gap));
  const key = enc(g.key);
  const dest = b.active && !g.fin ? '/live?match='+key : '/matchup/'+enc(a.id)+'-vs-'+enc(z.id);
  return `<section class="sb-feature" aria-label="Selected game">
    <div class="sb-caption"><span>${g.mine?'Your matchup':'Featured matchup'}</span><span>${esc(g.status)}</span></div>
    <div class="sb-versus">${side(a)}<span class="sb-vs">VS</span>${side(z)}</div>
    <div class="sb-outcome">${outcome}</div>
    <div class="sb-actions">${link(versus(a.id,z.id),'Rivalry · '+series)}${link(dest,b.active&&!g.fin?'View lineups':'Compare teams')}</div>
  </section>`;
}

function matchRows(b) {
  if (!b.rows.length) return link('/live','All scores');
  return title('Scoreboard',link('/live','All scores')) + '<div class="sb-games">' + b.rows.map(g=>{
    const [a,z] = g.sides;
    const cell = t => `<span>${ui.avatar(t.id,{size:25})}<span>${name(t.id)}</span></span>`;
    return `<button type="button" class="sb-game" aria-pressed="${g===b.focused}" data-match="${esc(g.key)}">
      ${cell(a)}<b>${points(a.pts)}</b><small>${g.status==='Projected'?'Proj':g.status==='Scheduled'?'Next':g.status==='Unofficial'?'Est':g.status==='Last update'?'Saved':g.status}</small><b>${points(z.pts)}</b>${cell(z)}
    </button>`;
  }).join('')+'</div>';
}

function insight(path, icon, label, text, cls = '') {
  return `<a class="sb-story ${cls}" href="#${esc(path)}">${ui.icon(icon,{size:20})}<span><b>${esc(label)}</b><small>${esc(text)}</small></span>${arrow}</a>`;
}

function context(b,st) {
  const {s,me,c,wk,focused,now,current}=b;
  const items=[];
  const today = s===current && s.live && now===wk;
  const updates = me ? newsFor(me).items.filter(x=>!x.read) : [];
  const slot = me ? `<a class="sb-story" href="#/my-team" data-team-home>${ui.icon('jersey',{size:20})}<span><b>My team ${updates.length?`<span class="mt-unread">${updates.length}</span>`:''}</b><small>${esc(updates[0]?.title || 'Review starters, bench options and news')}</small></span>${arrow}</a>` :
    `<button type="button" class="sb-story" data-team-home data-you>${ui.icon('person',{size:20})}<span><b>Choose your team</b><small>See your matchup, lineup and news</small></span>${arrow}</button>`;
  if (today) {
    const closed = c && lay.isClosed(c.year,c.week);
    const pick = st.legs?.find(x=>x.by===me);
    const status = !c ? 'Open saved slips' : st.error ? 'Live count unavailable · View slip' : !st.legs ? 'Checking submissions…' :
      [st.legs.length+'/'+data.ids.length+' in',pick?.bet || (closed?'Entries closed':'Closes '+lay.closeText(c.year,c.week))].join(' · ');
    const ticket=insight('/lay','ticket',c&&!st.error&&st.legs&&!pick&&me&&!closed?'Add your parlay leg':'Weekly parlay',status,'sb-slip');
    items.push(...(c&&!closed&&me&&!pick ? [ticket,slot] : [slot,ticket]));
  }
  if (focused) {
    const [a,b]=focused.sides.map(t=>t.id);
    const games=data.GAMES.filter(g=>g.reg && byPair(g,focused.key) && (g.year<s.year || g.year===s.year&&g.week<=wk));
    if (games.length) {
      const delta=games.reduce((sum,g)=>sum+Math.round((g.sa-g.sb)*100)*(g.a===a?1:-1),0);
      const last=games.at(-1);
      const title = delta===0?'Level on total points':data.name(delta>0?a:b)+' leads by '+fmt(Math.abs(delta)/100)+' total points';
      items.push(insight(versus(a,b),'versus',title,
        games.length+' regular-season '+(games.length===1?'meeting':'meetings')+' · Last: '+(last.tie?'tie':data.name(last.win)+' by '+fmt(last.margin))));
    }
  }
  const recapWeek = Math.max(0,...s.games.filter(g=>g.week<=wk).map(g=>g.week));
  if (recapWeek) {
    const headline = wrap(s.year,recapWeek)?.headline;
    if (headline) items.push(insight('/standings/'+s.year+'/wrap/'+recapWeek,'football','Week '+recapWeek+' recap',headline));
  }
  const group = s.games.filter(g=>g.week===wk);
  if(group.length){
    const best=group.reduce((a,b)=>a.margin<b.margin?a:b);
    items.push(insight('/puzzles?year='+s.year+'&week='+wk+'&match='+enc(week.gameKey(best.a,best.b)),'bolt',
      'Closest finish · '+fmt(best.margin)+' pts',data.name(best.a)+' '+fmt(best.sa)+' vs '+data.name(best.b)+' '+fmt(best.sb)));
  }
  if(today&&c)items.push(insight('/matchup','star','Matchup of the Week',c.locked?'See the vote and matchup preview':'Vote for this week’s biggest matchup'));
  if(s.games.some(g=>g.reg)){
    const regular=s.games.filter(g=>g.reg && (!wk||g.week<=wk));
    const end=Math.max(0,...regular.map(g=>g.week));
    if(end)items.push(insight('/league/standings?explore=rewind&y='+s.year+'&w='+end,'chart','Standings through Week '+end,'Trace movement and compare schedule luck'));
  }
  if(!today)items.push(slot);
  items.push(insight('/league/standings?explore=finder','search','Find a league record','Close calls, high scores and tough losses'));
  return title(today?'This week':'League history')+items.join('');
}

function content(ctx,st){
  const b=board(ctx.query,st.feed);
  if(!b)return ui.empty({title:'League data is syncing',body:'Your matchups will appear after the next Yahoo update.'});
  const sync=b.raw.proj?.at;
  const stamp=sync && !isNaN(Date.parse(sync)) ? ' · '+new Date(sync).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : '';
  const liveLabel=b.rows.some(g=>g.liveNow) ? 'ESPN estimates · Yahoo finals' : 'Yahoo projections'+stamp;
  return `<div class="sb-main">${filters(b)}${feature(b)}${matchRows(b)}
    <p class="sb-note">${!navigator.onLine?'Offline · ':''}${b.active?esc(liveLabel):'Yahoo · '+b.s.year+' season'}</p></div>
    <aside class="sb-sidefeed">${context(b,st)}</aside>`;
}

function stop(st){
  st.stop?.(); st.unwatch?.();
  st.stop=st.unwatch=null;
  st.key=null;
}

export default {
  id:'overview',title:'Home',
  render() {
    return ui.largeTitle({eyebrow:data.DATA?.league?.name || 'Fantasy Hub',title:'Game center',trailing:youButtonHTML()})+
      '<div class="fh-overview"></div>';
  },
  mount(el,ctx){
    const root=el.querySelector('.fh-overview');
    const st={key:null,feed:null,legs:null,error:null,html:null};
    ST.set(ctx,st);
    const paint=()=>{
      if(ST.get(ctx)!==st)return;
      const html=content(ctx,st);
      if(st.html===html)return;
      const active=document.activeElement;
      const i=root.contains(active)?[...root.querySelectorAll('a,button,select')].indexOf(active):-1;
      root.innerHTML=st.html=html;
      if(i>=0)root.querySelectorAll('a,button,select')[i]?.focus({preventScroll:true});
    };
    st.refresh=()=>{
      const c=week.current();
      if(st.key!==(c?.key||null) || st.source!==data.DATA){
        const same=!!c && st.key===c.key; // a sync's new league file, mid-week: the scores stay up while they're counted again
        stop(st); st.source=data.DATA;
        st.legs=st.error=null;
        if(!same)st.feed=null;
        if(c){
          st.key=c.key;
          st.stop=lay.subscribe(c.year,c.week,(legs,error)=>{
            if(st.key===c.key){st.legs=legs;st.error=error;paint();}
          });
          if(live.lineups(data.DATA,c.year,c.week))st.unwatch=live.watch(c.year,c.week,feed=>{
            if(st.key===c.key){st.feed=feed;paint();}
          });
        }
      }
      paint();
      if(data.me())loadNews().then(paint);
    };
    const select=(fields)=>{
      ctx.replace('/puzzles?'+new URLSearchParams(fields));
      ctx.screen.scrollTo({top:0,behavior:ui.RM?'auto':'smooth'});
    };
    root.addEventListener('change',e=>{
      if(e.target.matches('[data-season]'))select({year:e.target.value});
      if(e.target.matches('[data-week]'))select({year:root.querySelector('[data-season]').value,week:e.target.value});
    });
    root.addEventListener('click',e=>{
      const game=e.target.closest('[data-match]');
      if(game)select({year:root.querySelector('[data-season]').value,week:root.querySelector('[data-week]').value,match:game.dataset.match});
    });
    paint();
    ctx.timer(()=>{data.reload().catch(()=>{});st.refresh();},180000);
  },
  update(ctx){if(ctx.reason==='params')ctx.screen.scrollTop=0; ST.get(ctx)?.refresh();},
  onShow(ctx){ST.get(ctx)?.refresh();},
  onHide(ctx){const st=ST.get(ctx);if(st)stop(st);},
  unmount(el,ctx){const st=ST.get(ctx);if(st)stop(st);ST.delete(ctx);}
};
