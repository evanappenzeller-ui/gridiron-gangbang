import * as ui from '../core/ui.js';
import {youButtonHTML} from './you.js';
const groups = [
  ['League activity', [['/puzzles/daily','Weekly trivia','A fresh football challenge each Monday.'],['/pickem',"Pick’em",'NFL and college picks.'],['/matchup','Matchup of the Week','Vote, compare rivals and revisit results.']]],
  ['History & media', [['/draft','Draft & transactions','Draft classes, trades and roster moves.'],['/league/seasons','Season archive','Final standings, playoff brackets and past results.'],['/league/records','Record book','The highs, lows and all-time leaders.'],['/puzzles/media','Media Room','Press conferences and league videos.']]]
];
export default {id:'more',title:'More',render(){return ui.largeTitle({eyebrow:'Fantasy Hub',title:'More',trailing:youButtonHTML()})+groups.map(([title,rows])=>`<section class="fh-panel"><header class="fh-panel-head"><h2>${title}</h2></header><div class="fh-menu">${rows.map(([path,name,detail])=>`<a href="#${path}"><span><b>${name}</b><small>${detail}</small></span>${ui.icon('chevron-right',{size:20})}</a>`).join('')}</div></section>`).join('');},mount(){}};
