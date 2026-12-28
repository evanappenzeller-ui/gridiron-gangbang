import * as ui from '../core/ui.js';
import * as data from '../core/data.js';
import * as daily from '../core/daily.js';
import {mountBoard, countdownHTML} from './board.js';
const ST = new WeakMap();
function card() {
  if (daily.status === 'error') return ui.empty({title:'Trivia could not load',body:'Check your connection and try again.',action:{label:'Retry',attrs:{'data-trivia-retry':''}}});
  if (daily.status !== 'ready') return ui.skeleton('rows',3,{label:'Loading weekly trivia'});
  const done = daily.allDone() || daily.playedElsewhere();
  if (daily.checkDay()) return `<section class="fh-panel"><h2>A new week of trivia is ready</h2><button class="btn btn-primary" data-trivia-new>Load this week</button></section>`;
  return `<section class="fh-panel fh-trivia"><p class="fh-eyebrow">${data.esc(daily.TODAY_LABEL)}</p><h2>${done ? 'Your challenge is complete' : 'How well do you know football?'}</h2><p class="fh-muted">One challenge each week. New questions every Monday at midnight on your device.</p><div class="fh-trivia-steps">${daily.STEPS.map((s,i)=>`<div><span>${i+1}</span><b>${data.esc(s.label)}</b><small>${s.done() ? 'Complete' : 'To play'}</small></div>`).join('')}</div><button type="button" class="btn btn-primary btn-block" data-trivia-play>${done ? 'View results' : daily.anyStarted() ? 'Continue trivia' : 'Start trivia'}</button>${done ? countdownHTML() : ''}</section>`;
}
export default {
  id:'puzzles',title:'Weekly Trivia',
  render(){return `<div class="fh-trivia-body">${card()}</div><div class="c-board-host"></div>`;},
  mount(el,ctx){
    const st={el,board:mountBoard(el.querySelector('.c-board-host'),{mode:'today',ctx})};ST.set(ctx,st);
    const draw=()=>{if(ST.get(ctx)!==st)return;el.querySelector('.fh-trivia-body').innerHTML=card();st.board.refresh({animate:false});};st.draw=draw;
    ctx.on('daily',draw);ctx.timer(draw,60000);
    el.addEventListener('click',e=>{
      if(e.target.closest('[data-trivia-new]'))location.reload();
      if(e.target.closest('[data-trivia-retry]'))daily.ensure().then(draw).catch(draw);
      if(e.target.closest('[data-trivia-play]')){if(daily.checkDay()){draw();return;}ctx.nav(daily.allDone() || daily.playedElsewhere() ? '/puzzles/results' : '/puzzles/play/'+daily.slug(daily.firstOpen()));}
    });
    daily.ensure().then(draw).catch(draw);
  },
  update(ctx){ST.get(ctx)?.draw();},onShow(ctx){ST.get(ctx)?.draw();},
  unmount(el,ctx){ST.get(ctx)?.board.destroy();ST.delete(ctx);}
};
