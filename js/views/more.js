import * as ui from '../core/ui.js';
import {dynastyOpen} from '../core/features.js';
import {youButtonHTML} from './you.js';

const games = [
  ['daily','Weekly trivia','puzzles'],
  ['17-0','17–0','seventeen'],
  ['drill','Two-Minute Drill','drill'],
  ['kick','Kick It','kick'],
  ['return','Return Man','return'],
  ['blitz','Blitz Breakout','blitz'],
  ['dynasty','Gridiron Rivals','dynasty'],
  ['keep','Keepfall','keep']
];
const groups = [
  ['League activity', [['/my-team','My team','Lineup advice and news for your players.'],['/pickem','Pick’em','NFL and college picks.'],['/matchup','Matchup of the Week','Vote, compare rivals and revisit results.']]],
  ['History & media', [['/draft','Draft & transactions','Draft classes, trades and roster moves.'],['/league/seasons','Season archive','Final standings and playoff brackets.'],['/league/records','Record book','All-time leaders and league records.'],['/puzzles/media','Media Room','Press conferences and league videos.']]]
];

function gameTiles() {
  const profile = dynastyOpen();
  return games.map(([id, name, art]) => {
    const choose = !profile && (id === 'dynasty' || id === 'keep');
    const tag = choose ? 'button' : 'a';
    const action = choose ? 'type="button" data-you' : 'href="#/puzzles/' + id + '"';
    const label = choose ? 'Choose profile' : id === 'daily' ? 'Weekly' : ['dynasty','keep'].includes(id) ? 'Anytime' : 'Daily';
    return `<${tag} class="fh-tile" data-game="${id}" ${action}>
      <img src="img/games/tiles/${art}-v1.webp" alt="" width="60" height="80" loading="lazy" decoding="async">
      <span><b>${name}</b><small>${label}</small></span>
    </${tag}>`;
  }).join('');
}

export default {
  id:'more', title:'More',
  render() {
    const menu = groups.map(([title,rows]) => `<section class="fh-panel"><h2>${title}</h2><div class="fh-menu">${rows.map(([path,name,detail])=>`<a href="#${path}"><span><b>${name}</b><small>${detail}</small></span>${ui.icon('chevron-right',{size:20})}</a>`).join('')}</div></section>`).join('');
    return ui.largeTitle({eyebrow:'Fantasy Hub',title:'More',trailing:youButtonHTML()})
      + `<div class="fh-more"><section class="fh-panel fh-library"><h2>Games</h2><div class="fh-games">${gameTiles()}</div></section>${menu}</div>`;
  },
  mount() {},
  update(ctx) {
    if (ctx.reason === 'me') ctx.screen.querySelector('.fh-games').innerHTML = gameTiles();
  }
};
