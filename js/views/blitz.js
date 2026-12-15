// Blitz Breakout (#/puzzles/blitz, pushed over Daily Games from its case on the Home shelf; Dec 1 2026, Evan: "Start
// designing a Jetpack joyride like game called blitz breakout. The game will play like Jetpack joyride with obstacles to
// avoid with a moving background. The scenery changes every so often. The game should include coins to pick up and
// vehicles to collect. Once the vehicle crashes, the player will continue on. Defenders come flying on to make the tackle
// similar to the missiles in joyride. The game will start with the player breaking through the wall. The sprite
// animations should include running, landing, and flying on their Jetpack"). Everyone; BETA on its case. The
// defenders became flaming footballs the same day (Evan: "Replace defenders with flaming footballs").
// The screen is the game, full screen (no tab bar): the title (he waits in his stance behind the locker-room wall), the
// charge through the wall, the run (hold anywhere, Space, W or ↑ to fire the jetpack; let go to fall), the hit and the
// card (yards, coins, best). Pause: the button, Escape, or leaving the screen or the app.
// A daily game since Dec 2 2026 (Evan: "Make the blitz breakout game mode a daily game. The Keepfall and Gridiron Rivals
// games should be the only repeatable games"): one run a day (core/blitz.js begin/dayOf, core/blitz-board.js todayOf: this
// phone's run, or another phone's on the board). Once it's in, the title and the run's card show today's yards and the
// next run's countdown in place of Break out / Run it back; the shop, the challenges and the leaderboard stay open. A run
// is kept as it goes (keepLive), so one left behind still counts where it got to; leaving the screen mid-run ends it there.
// Evan's Test play (views/games.js testAll) runs as often as he likes: nothing banked, posted or used up.
// The rules are core/blitz.js; the drawing views/blitz-art.js; the sound views/blitz-sound.js (the speaker in the corner
// turns it off). Each profile's best and coins stay on this phone (core/blitz.js load/bank); its best run of each day
// goes on the leaderboard (core/blitz-board.js: Today and the Season, from the title's and the card's Leaderboard), and
// its coins buy gear, uniforms and jet flames in the shop (core/blitz-shop.js; the title's and the card's Shop); three
// challenges at a time raise its level (core/blitz-challenges.js: the title's level, a toast when one's done mid-run, the
// run's card, a level-up card, the Challenges card).
// Owner: BLITZ.
import * as ui from '../core/ui.js';
import * as data from '../core/data.js';
import * as daily from '../core/daily.js';
import * as B from '../core/blitz.js';
import * as BB from '../core/blitz-board.js';
import * as SHOP from '../core/blitz-shop.js';
import * as CH from '../core/blitz-challenges.js';
import * as A from './blitz-art.js';
import * as SFX from './blitz-sound.js';
import * as SC from './blitz-scenes.js';
import * as SP from './blitz-sprites.js';
import * as PRESENT from './blitz-presentation.js';

const esc = data.esc;
const nf = n => Number(n || 0).toLocaleString('en-US');
const plural = (n, w) => `${nf(n)} ${w}${n === 1 ? '' : 's'}`;
// the speaker in the corner (no speaker in the app's icon set)
const SPEAKER = on => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 9.2h3.8L12 5.3v13.4l-4.7-3.9H3.5z" fill="currentColor"/>`
  + (on ? `<path d="M15.6 8.6a4.8 4.8 0 0 1 0 6.8M18.2 6.1a8.4 8.4 0 0 1 0 11.8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>`
    : `<path d="M15.8 9.4l5 5.2m0-5.2l-5 5.2" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>`) + `</svg>`;
// the shop's bag, and its gear's marks (no such icons in the app's set)
const BAG = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" fill="currentColor"/><path d="M8.5 9V6.5a3.5 3.5 0 0 1 7 0V9" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
const GEAR_ICON = {
  magnet: `<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M9 6h6v13a3 3 0 0 0 6 0V6h6v13a9 9 0 0 1-18 0z" fill="#E23B3B"/><path d="M9 6h6v5H9zM21 6h6v5h-6z" fill="#E8EDF5"/></svg>`,
  head: `<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M18 4c6 4 8 11 6 18l-6 3-6-3c-2-7 0-14 6-18z" fill="#E8EDF5"/><circle cx="18" cy="14" r="3.2" fill="#2457D6"/><path d="M12 22l-4 5 6-1zM24 22l4 5-6-1z" fill="#E23B3B"/><path d="M15 26q3 8 3 8t3-8z" fill="#FFB21E"/></svg>`,
  wind: `<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M18 4l11 4v8c0 8-5 13-11 16C12 29 7 24 7 16V8z" fill="#2FB8A8"/><path d="M12 17l4 4 8-9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};
// a jersey in a uniform's colour, his 7 on it; a flame in a style's colours
const jerseySVG = col => `<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M12 5l-8 5 3 7 4-2v16h14V15l4 2 3-7-8-5c-1 2.5-3 4-6 4s-5-1.5-6-4z" fill="${col}" stroke="rgba(0,0,0,.35)" stroke-width="1"/><text x="18" y="25" text-anchor="middle" font-size="10" font-weight="800" fill="#fff" font-family="Barlow Condensed, Arial Narrow, sans-serif">7</text></svg>`;
const flameSVG = f => {
  const c = f.rainbow ? ['255,255,255', '255,90,90', '90,120,255'] : f.c, id = 'bbf-' + f.id;
  return `<svg viewBox="0 0 36 36" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0">`
    + (f.rainbow ? `<stop offset="0" stop-color="#7a3cff"/><stop offset=".35" stop-color="#2fb8ff"/><stop offset=".6" stop-color="#3bd16a"/><stop offset=".8" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff4d4d"/>`
      : `<stop offset="0" stop-color="rgb(${c[2]})"/><stop offset=".55" stop-color="rgb(${c[1]})"/><stop offset="1" stop-color="rgb(${c[0]})"/>`)
    + `</linearGradient></defs><path d="M18 3c4 6 10 9 10 18a10 10 0 0 1-20 0c0-5 3-7 4-10 1 3 3 4 3 4 0-5 1-8 3-12z" fill="url(#${id})"/>`
    + `<path d="M18 17c2 3 5 5 5 9a5 5 0 0 1-10 0c0-3 3-5 5-9z" fill="rgb(${c[0]})" opacity=".85"/></svg>`;
};
// the challenges' marks (our own): by family, the two style ones by their own
const GOAL_ICON = {
  yards: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4h5l4 15h-13z" fill="#F07A1A"/><path d="M8.3 9.5h7.4l1 3.8H7.3z" fill="#fff"/><rect x="3" y="18.5" width="18" height="2.8" rx="1" fill="#F07A1A"/></svg>`,
  coins: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="#FFD23F" stroke="#C98A10" stroke-width="1.6"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#E8A912" stroke-width="1.4"/></svg>`,
  fire: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 16c3-.6 3.6-5 7.2-6.6-1.6 3 .6 3.8-.5 6.4z" fill="#FF7A1A"/><path d="M4 18.5c2-.5 3-3 5.5-4-1 2 .4 2.4-.5 4z" fill="#FFD23F"/><ellipse cx="14.8" cy="11.2" rx="6.6" ry="4.1" transform="rotate(-32 14.8 11.2)" fill="#8B4A22"/><path d="M12.4 12.8l4.8-3.1M13.6 10.6l1 1.5M15 9.7l1 1.5" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/></svg>`,
  chains: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="11" width="10" height="6.5" rx="3.2" fill="none" stroke="#B7C3D6" stroke-width="2"/><rect x="11.5" y="11" width="10" height="6.5" rx="3.2" fill="none" stroke="#B7C3D6" stroke-width="2"/><path d="M15 1.8l-2.4 4.6h3.2l-2.4 4.4" stroke="#7FE3FF" stroke-width="1.7" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  rides: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6" fill="#26282E" stroke="#6A7282" stroke-width="1.6"/><circle cx="12" cy="12" r="3.4" fill="#B7C3D6"/><path d="M12 4v5M12 15v5M4 12h5M15 12h5" stroke="#B7C3D6" stroke-width="1.5"/></svg>`,
  line: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="10" width="20" height="4" rx="1" fill="#FFD23F"/><path d="M4 5.5v13M20 5.5v13" stroke="#E8EDF5" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  air: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c3 4 6.2 6 6.2 11a6.2 6.2 0 0 1-12.4 0c0-3 2-4 2.6-6 .7 1.8 2 2.5 2 2.5 0-3 .6-5 1.6-7.5z" fill="#FF8A1E"/><path d="M12 11c1.4 2 3.1 3 3.1 5.1a3.1 3.1 0 0 1-6.2 0c0-2 1.7-3.1 3.1-5.1z" fill="#FFE27A"/></svg>`,
  turf: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 16c0-3.2 1.2-6.4 3.4-7.4l3 3 3.2-1 4 2.1c3 1 5.4 2 5.4 4.1V18H2.5z" fill="#E8EDF5"/><path d="M6.5 11.5l2.3 2.2M10 10.8l1.5 2.4" stroke="#C2202C" stroke-width="1.3"/><path d="M4 18.3h2v2.2H4zM9 18.3h2v2.2H9zM14 18.3h2v2.2h-2zM19 18.3h1.6v2.2H19z" fill="#9AA4B2"/></svg>`
};
const goalIcon = id => GOAL_ICON[id === 'air' || id === 'turf' ? id : Object.hasOwn(CH.CATALOG, id) ? CH.CATALOG[id].f : ''] || '';
const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// a level's place: the level, its title, the XP into it and what the next one needs
function lvInfo(ch) {
  const L = Math.max(1, ch.lv || 1), at = CH.xpAt(L), nx = CH.need(L), into = Math.max(0, Math.min(nx, (ch.xp || 0) - at));
  return {L, title: CH.titleOf(L), into, nx, pct: Math.min(100, into / nx * 100)};
}
// a look a level unlocks, by name ('Silver Streak uniform', 'Comet jet flame')
const lookName = what => (what.startsWith('suit:') ? `${SHOP.suitOf(what.slice(5)).name} uniform` : `${SHOP.flameOf(what.slice(6)).name} jet flame`);
// what reaching a level pays, in words
function rewardWords(r) {
  const out = [];
  if (r.coins) out.push(plural(r.coins, 'coin'));
  if (r.head) out.push(r.head === 1 ? 'a Head Start' : `${r.head} Head Starts`);
  if (r.wind) out.push(r.wind === 1 ? 'a Second Wind' : `${r.wind} Second Winds`);
  if (r.item) out.push(`the ${lookName(r.item)}`);
  return out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out[out.length - 1]}` : out[0] || '';
}
const ST = new Map();
// (the second set's rides, Dec 3 2026: the eagle kind flies on the Warhawk, or the Jet Bike every other ride: rideSheetOf)
const VEH_NAME = {eagle: 'The Warhawk', jetbike: 'The Jet Bike', buggy: 'The ATV', truck: 'The Muscle Car'};
const rideSheetOf = run => (run.veh && run.veh.kind === 'eagle' && run.vehicles % 2 === 0 && SP.ready('jetbike') ? 'jetbike' : run.veh && run.veh.kind);
const VEH_HINT = {eagle: 'Hold to climb', jetbike: 'Hold to climb', buggy: 'Tap to hop', truck: 'Tap to hop · faster'};
const WHY = {zap: 'Zapped by the chains', laser: 'Caught on the first-down line', fire: 'Torched by a flaming football'};
// The day's run (one a day): today's as this profile has it, here or on the board; and the time to the next one
// (the checks' phones may run as often as they like: __dev.many; never set by the app)
const todayOf = () => DEV.many ? {played: false, y: 0, c: 0, live: false, elsewhere: false} : BB.todayOf(B.dayNumber());
const untilNext = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1) - t; };
// (what the title shows of it: when this changes, the title's drawn again)
const daySig = () => { const t = todayOf(); return `${B.testing() ? 1 : 0}|${B.dayNumber()}|${t.played ? 1 : 0}|${t.live ? 1 : 0}|${t.y}|${t.elsewhere ? 1 : 0}`; };
// Played today: the run's yards (and where they stand today), and the countdown to the next run
function todayHTML(t) {
  const me = BB.boardState() === 'ready' ? BB.myPlace() : null, place = me ? `${ui.ordinal(me.rank)} of ${nf(me.of)} today` : '';
  const cd = ui.untilText(untilNext());
  return `<div class="bb-today" role="group" aria-label="${esc(`Today’s run: ${nf(t.y)} yards${t.elsewhere ? ', on another phone' : ''}${place ? `, ${place}` : ''}. Next run in ${cd}`)}">`
    + `<span class="bb-today-v" aria-hidden="true"><b>${nf(t.y)}</b><small>${t.elsewhere ? 'YDS · OTHER PHONE' : place ? `YDS · ${esc(place.replace(' today', '').toUpperCase())}` : 'YDS TODAY'}</small></span>`
    + `<span class="bb-today-cd" aria-hidden="true">${ui.icon('clock', {size: 14})}<span>Next run in<b data-bb-cd>${esc(cd)}</b></span></span></div>`;
}

// ============================================================================ Markup
function cardTitle(s) {
  const r = B.load(), test = B.testing(), t = todayOf(), done = t.played && !test;
  s.daySig = daySig();
  return `<div class="bb-card bb-title-card">`
    + `<p class="bb-kick">${test ? 'TEST PLAY' : done ? 'TODAY’S RUN IS IN' : 'ONE RUN A DAY'} <i>BETA</i></p>`
    + `<div class="bb-title-art"><div><p class="bb-eyebrow">THE GETAWAY STARTS HERE</p><h1 class="bb-logo"><span>BLITZ</span><b>BREAKOUT</b></h1></div><img class="bb-title-hero" src="img/blitz/sprites/${SHOP.heroOf(r.shop.hero).sheet}-icon-v1.webp" alt="" width="112" height="136"></div>`
    + (r.runs ? chListHTML(r) : `<p class="bb-how">Hold to fly. Release to drop. Grab coins, dodge danger, and steal a ride.</p>`)
    + `<div class="bb-stats"><span><b>${nf(r.best)}</b><small>Best yards</small></span>${lvlCellHTML(r)}</div>`
    + (done ? todayHTML(t)
      : `<div class="bb-gorow"><button type="button" class="bb-btn is-go" data-bb-play>${ui.icon('play-fill')}<span>Break out</span></button>${test ? '' : headChipHTML(r)}</div>`)
    + linksHTML(r, done && !t.live)
    + `</div>`;
}
// The title's level: the badge, the title and the XP into it (it opens the Challenges card)
function lvlCellHTML(r) {
  const i = lvInfo(r.ch);
  return `<button type="button" class="bb-lvl" data-bb-goals aria-label="${esc(`Level ${i.L}, ${i.title}: ${nf(i.into)} of ${nf(i.nx)} XP to level ${i.L + 1}. Challenges`)}">`
    + `<span class="bb-badge" aria-hidden="true">${i.L}</span><span class="bb-lvl-t" aria-hidden="true"><b>${esc(i.title)}</b>`
    + `<i class="bb-bar"><i style="width:${i.pct.toFixed(1)}%"></i></i><small>${nf(i.into)}/${nf(i.nx)} XP</small></span></button>`;
}
// The three challenges, short, for a player who has run before (on a tall enough screen: the CSS)
function chListHTML(r) {
  const st = CH.state(r.ch, B.profileKey());
  return `<ul class="bb-chl" aria-label="Challenges">` + st.a.map(slot => {
    const c = CH.CATALOG[slot.id], n = CH.targetOf(slot);
    const label = c.k === 'run' ? (slot.p ? `best ${nf(slot.p)}` : 'not yet') : `${nf(slot.p)} of ${nf(n)}`;
    return `<li><span class="sr-only">${esc(`${CH.wordOf(slot)}: ${label}`)}</span><span class="bb-gi" aria-hidden="true">${goalIcon(slot.id)}</span>`
      + `<span class="bb-chl-w" aria-hidden="true">${esc(CH.wordOf(slot, true))}</span><span class="bb-chl-v" aria-hidden="true">${nf(slot.p)}/${nf(n)}</span></li>`;
  }).join('') + `</ul>`;
}
// The Head Start switch by the go button, while one's held: on, the next run starts with one (core/blitz-shop.js)
function headChipHTML(r) {
  const n = r.shop.head, on = r.shop.useHead;
  if (!n) return '';
  return `<button type="button" class="bb-hs${on ? ' is-on' : ''}" data-bb-hs aria-pressed="${on}" aria-label="${esc(`Head Start: ${n} held, ${on ? 'on' : 'off'} for the next run`)}">`
    + `${GEAR_ICON.head}<b>×${nf(n)}</b></button>`;
}
// The way to the leaderboard, with where you stand today (patched as the board comes in: placeText)
function placeText() {
  if (BB.boardState() !== 'ready') return '';
  const me = BB.myPlace();
  if (me) return `${ui.ordinal(me.rank)} of ${nf(me.of)} today`;
  const top = BB.boardRows()[0];
  return top ? `Leader: ${top.name} ${nf(top.y)}` : '';
}
// The leaderboard, the shop, and (for a daily result) a direct challenge to the league.
const linksHTML = (r = B.load(), share = false) => `<div class="bb-links${share ? ' has-share' : ''}">`
  + `<button type="button" class="bb-link" data-bb-board>${ui.icon('trophy-fill')}<span><b>Leaderboard</b><em data-bb-place>${esc(placeText())}</em></span></button>`
  + `<button type="button" class="bb-link is-shop" data-bb-shop>${BAG}<span><b>Shop</b><em data-bb-wallet>${esc(plural(r.coins, 'coin'))}</em></span></button>`
  + (share ? `<button type="button" class="bb-link is-share" data-bb-share>${ui.icon('share')}<span><b>Share score</b></span></button>` : '')
  + `</div>`;

// Only share this profile's completed daily run. Match any rank at tap time, not when the card first paints.
function canShareOver(s) {
  return !DEV.many && s.run && !s.run.test && s.result?.saved && s.resultKey === B.profileKey();
}
function shareScore(s) {
  if (B.testing() || DEV.many) return;
  const today = B.dayNumber();
  let yd, day;
  if (s.mode === 'over' && canShareOver(s)) {
    yd = B.yards(s.run); day = s.run.day;
  } else if (s.mode === 'title') {
    const r = todayOf();
    if (!r.played || r.live) return;
    yd = r.y; day = today;
  } else return;
  const place = day === today && BB.boardState() === 'ready' ? BB.myPlace(day) : null;
  const rank = place && place.y === yd ? ` • #${nf(place.rank)} today` : '';
  // Call directly during the tap: iOS requires user activation for its share sheet.
  ui.share({text: `Blitz Breakout • ${nf(yd)} yds${rank}. Beat me.`, url: ui.absLink('/puzzles/blitz')}).then(result => {
    if (s.dead) return;
    if (result === 'copied') ui.toast('Score and link copied.');
    else if (result === 'unavailable') ui.toast('Couldn’t share your score.');
  });
}

// The shop: Gear (the Coin Magnet, Head Starts, Second Winds), Uniforms and Jet flames; what you have to spend on top
const SHOP_TABS = [['gear', 'Gear'], ['heroes', 'Players'], ['suits', 'Uniforms'], ['flames', 'Jet flames']];
// a player's picture (his stance, cut with his sheet: tools/blitz/sprites/sheets_v3.py)
// a team uniform's picture: its cell of the 32 team skins (img/blitz/sprites/teams-icon-v1.webp, cut by sheets_v3.py)
const teamIcon = x => `<i class="bb-team-ic" style="--i:${x.i}"></i>`;
const suitSW = x => (x.team ? teamIcon(x) : jerseySVG(x.sw));
const heroIcon = x => `<img class="bb-hero-ic" src="img/blitz/sprites/${x.sheet}-icon-v1.webp" alt="" width="40" height="40" decoding="async" loading="lazy">`;
function cardShop(s) {
  const tab = SHOP_TABS.some(([k]) => k === s.shopTab) ? s.shopTab : 'gear', r = B.load();
  return `<div class="bb-card bb-board-card bb-shop-card" role="dialog" aria-label="Shop">`
    + `<div class="bb-shop-top"><h2 class="bb-h bb-board-h">${BAG}<span>Shop</span></h2>`
    + `<span class="bb-wallet" data-bb-purse aria-label="${esc(plural(r.coins, 'coin'))} to spend"><i class="bb-coin" aria-hidden="true"></i><b aria-hidden="true">${nf(r.coins)}</b></span></div>`
    + `<div class="bb-tabs is-${SHOP_TABS.length}" role="tablist" aria-label="Shop">`
    + SHOP_TABS.map(([k, w]) => `<button type="button" role="tab" class="bb-tab" id="bb-stab-${k}" aria-controls="bb-shop" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" data-bb-stab="${k}">${w}</button>`).join('')
    + `</div><div class="bb-board" id="bb-shop" role="tabpanel" tabindex="0" aria-labelledby="bb-stab-${tab}" data-bb-shoprows>${shopBody(tab, r)}</div>`
    + `<button type="button" class="bb-btn" data-bb-shop-done>${ui.icon('chevron-left')}<span>Back</span></button>`
    + `</div>`;
}
function buyButton(what, name, price, coins) {
  if (price == null) return `<span class="bb-tag">Max</span>`;
  const short = price - coins;
  return short > 0
    ? `<button type="button" class="bb-buy" disabled aria-label="${esc(`${name}: ${nf(price)} coins, ${nf(short)} more needed`)}"><i class="bb-coin" aria-hidden="true"></i>${nf(price)}</button>`
    : `<button type="button" class="bb-buy" data-bb-buy="${what}" aria-label="${esc(`Buy ${name} for ${nf(price)} coins`)}"><i class="bb-coin" aria-hidden="true"></i>${nf(price)}</button>`;
}
const itemLI = (what, sw, name, line, act) => `<li class="bb-item" data-bb-item="${what}"><span class="bb-sw" aria-hidden="true">${sw}</span>`
  + `<span class="bb-item-nm"><b>${esc(name)}</b><small>${esc(line)}</small></span>${act}</li>`;
function shopBody(tab, r) {
  const sh = r.shop;
  if (tab === 'gear') {
    const lv = sh.mag, M = SHOP.MAGNET, H = SHOP.ITEMS.head, W = SHOP.ITEMS.wind;
    return `<ul class="bb-items">`
      + itemLI('magnet', GEAR_ICON.magnet, `${M.name}${lv ? ` · Level ${lv}` : ''}`,
        lv >= M.prices.length ? 'At its strongest: coins fly to you from far off' : lv ? 'Next level reaches further for coins' : 'Coins near you fly to you',
        buyButton('magnet', `${M.name} level ${lv + 1}`, SHOP.priceOf(r, 'magnet'), r.coins))
      + itemLI('head', GEAR_ICON.head, `${H.name} ×${nf(sh.head)}`, H.line, buyButton('head', H.name, SHOP.priceOf(r, 'head'), r.coins))
      + itemLI('wind', GEAR_ICON.wind, `${W.name} ×${nf(sh.wind)}`, W.line, buyButton('wind', W.name, SHOP.priceOf(r, 'wind'), r.coins))
      + `</ul><p class="bb-note is-small">One of each a run. A Head Start goes on when its switch by Break out is on.</p>`;
  }
  if (tab === 'heroes') {
    return `<ul class="bb-items">` + SHOP.HEROES.map(x => {
      const what = `hero:${x.id}`, owned = SHOP.owns(r, what), on = owned && sh.hero === x.id;
      const act = on ? `<span class="bb-tag is-on">${ui.icon('check')}<span>On</span></span>`
        : owned ? `<button type="button" class="bb-buy is-wear" data-bb-equip="${what}" aria-label="${esc(`Play as ${x.name}`)}">Play</button>`
        : buyButton(what, x.name, x.price, r.coins);
      return itemLI(what, heroIcon(x), x.name, on ? `Playing · ${x.line}` : owned ? `Yours · ${x.line}` : x.line, act);
    }).join('') + `</ul><p class="bb-note is-small">A uniform recolours whoever is on.</p>`;
  }
  const kind = tab === 'suits' ? 'suit' : 'flame', list = kind === 'suit' ? SHOP.SUITS : SHOP.FLAMES;
  return `<ul class="bb-items">` + list.map(x => {
    const head = kind === 'suit' && x.team && x.i === 0 ? `</ul><h3 class="bb-sub">NFL teams</h3><ul class="bb-items">` : '';
    const what = `${kind}:${x.id}`, on = sh[kind] === x.id && SHOP.owns(r, what), owned = SHOP.owns(r, what), lock = SHOP.lockOf(what);
    const act = on ? `<span class="bb-tag is-on">${ui.icon('check')}<span>On</span></span>`
      : owned ? `<button type="button" class="bb-buy is-wear" data-bb-equip="${what}" aria-label="${esc(`Put on ${x.name}`)}">${kind === 'suit' ? 'Wear' : 'Use'}</button>`
      : lock ? `<span class="bb-tag is-lock">Level ${lock}</span>` // (levels only: never sold)
      : buyButton(what, x.name, x.price, r.coins);
    const line = on ? (kind === 'suit' ? 'Wearing' : 'Using') : owned ? (lock ? 'Yours: a level unlocked it' : 'Yours') : lock ? `Unlocks at level ${lock}` : `${nf(x.price)} coins`;
    return head + itemLI(what, kind === 'suit' ? suitSW(x) : flameSVG(x), x.name, line, act);
  }).join('') + `</ul>`;
}
// The leaderboard: Today (everyone's best run today) and the Season (everyone's best run so far)
function cardBoard(s) {
  const tab = s.boardTab === 'season' ? 'season' : 'today';
  return `<div class="bb-card bb-board-card" role="dialog" aria-label="Leaderboard">`
    + `<h2 class="bb-h bb-board-h">${ui.icon('trophy-fill')}<span>Leaderboard</span></h2>`
    + `<div class="bb-tabs" role="tablist" aria-label="Leaderboard">`
    + [['today', 'Today'], ['season', 'Season']].map(([k, w]) => `<button type="button" role="tab" class="bb-tab" id="bb-tab-${k}" aria-controls="bb-rows" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" data-bb-tab="${k}">${w}</button>`).join('')
    + `</div><div class="bb-board" id="bb-rows" role="tabpanel" tabindex="0" aria-labelledby="bb-tab-${tab}" data-bb-rows>${boardBody(tab)}</div>`
    + `<button type="button" class="bb-btn" data-bb-board-done>${ui.icon('chevron-left')}<span>Back</span></button>`
    + `</div>`;
}
function boardBody(tab) {
  const st = BB.boardState(), note = t => `<p class="bb-note">${esc(t)}</p>`;
  if (st === 'off') return note('The leaderboard isn’t available on this phone.');
  if (st === 'wait') return note('The leaderboard couldn’t load. Check your connection and come back.');
  if (st === 'loading') return note('Loading the leaderboard…');
  const rows = tab === 'season' ? BB.seasonRows() : BB.boardRows();
  const foot = B.profileKey() === 'visitor' ? note('Pick who you are (Who are you?) to put your runs on the board.') : '';
  if (!rows.length) return note(tab === 'season' ? 'No runs on the board yet.' : 'No runs on the board today. Be the first.') + foot;
  // (a key to the tags, when one shows)
  const key = rows.some(r => r.b) ? `<p class="bb-note is-small bb-bst-key"><span class="bb-bst-k">${boostTag(B.BOOST.head)} Head Start,</span> <span class="bb-bst-k">${boostTag(B.BOOST.wind)} Second Wind:</span> <span>boosted runs</span></p>` : '';
  return `<ol class="bb-rows">${rows.map(r => rowHTML(r, tab)).join('')}</ol>${key}${foot}`;
}
// The run's card on a boosted run: tagged on the leaderboard when it's the day's best this profile posts; else only boosted
function boostNoteHTML(run, res) {
  const b = B.boostOf(run);
  if (!b || (res && res.saved === false)) return '';
  const posts = !!(res && res.dayBest) && (s => s !== 'visitor')(B.profileKey());
  return `<p class="bb-bst-note">${boostTag(b)}<span>Boosted<span class="sr-only"> by ${esc(boostWords(b))}</span>${posts ? ': tagged on the leaderboard' : ''}</span></p>`;
}
// a boosted run's tag: the marks of what boosted it, and its words
const boostWords = b => [b & B.BOOST.head ? 'a Head Start' : '', b & B.BOOST.wind ? 'a Second Wind' : ''].filter(Boolean).join(' and ');
const boostTag = b => `<span class="bb-bst" aria-hidden="true">${b & B.BOOST.head ? GEAR_ICON.head : ''}${b & B.BOOST.wind ? GEAR_ICON.wind : ''}</span>`;
function rowHTML(r, tab) {
  const sub = (r.lv >= 2 ? `Lv ${r.lv} · ` : '') + (tab === 'season' ? `${plural(r.played, 'day')} played` : plural(r.c, 'coin'));
  const label = `${ui.ordinal(r.rank)}, ${r.name}${r.me ? ', you' : ''}${r.guest ? ', guest' : ''}${r.lv >= 2 ? `, level ${r.lv}` : ''}: ${nf(r.y)} yards${r.b ? `, boosted with ${boostWords(r.b)}` : ''}. ${sub.replace(/^Lv \d+ · /, '')}`;
  return `<li class="bb-r${r.me ? ' is-me' : ''}" aria-label="${esc(label)}">`
    + `<span class="bb-r-rk${r.rank <= 3 ? ' is-r' + r.rank : ''}" aria-hidden="true">${r.rank}</span>`
    + `<span class="bb-r-av" aria-hidden="true">${ui.nickAvatar(r.name, {size: 30, managerId: r.managerId || null, you: r.me})}</span>`
    + `<span class="bb-r-nm" aria-hidden="true"><b>${esc(r.name)}${r.me ? ' <i>YOU</i>' : r.guest ? ' <i class="is-g">GUEST</i>' : ''}</b><small>${esc(sub)}${r.b ? boostTag(r.b) : ''}</small></span>`
    + `<span class="bb-r-v" aria-hidden="true"><b>${nf(r.y)}</b><small>YDS</small></span></li>`;
}
function cardOver(s) {
  // (the banked coins as they are now: a trip to the shop from this card spends them)
  const run = s.run, yd = B.yards(run), now = B.load(), res = s.result || {rec: now, newBest: false};
  const why = WHY[run.why] || 'Down';
  return `<div class="bb-card bb-over-card" role="group" aria-label="Run over">`
    + `<p class="bb-kick">${esc(why)}</p>`
    + `<p class="bb-yd"><b>${nf(yd)}</b><small>YARDS</small></p>`
    + (res.newBest ? `<p class="bb-best is-new">NEW BEST</p>` : `<p class="bb-best">Best ${nf(res.rec.best)} yds</p>`)
    + boostNoteHTML(run, res)
    + goalsBlockHTML(s)
    + `<div class="bb-stats"><span><b>${nf(run.coins)}</b><small>Coins this run</small></span><span><b>${nf(now.coins)}</b><small>Coins banked</small></span><span><b>${nf(run.vehicles)}</b><small>Rides</small></span></div>`
    + linksHTML(now, canShareOver(s))
    // (one run a day: the next one's countdown and the way out; Test play runs it back)
    + (run.test || DEV.many ? `<div class="bb-row"><button type="button" class="bb-btn is-go" data-bb-play>${ui.icon('football')}<span>Run it back</span></button>`
        + (run.test ? '' : headChipHTML(now))
        + `<button type="button" class="bb-btn${!run.test && now.shop.head ? ' is-icon' : ''}" data-back aria-label="Leave">${ui.icon('chevron-left')}<span>Leave</span></button></div>`
      : `<div class="bb-row"><p class="bb-next" role="note">${ui.icon('clock', {size: 14})}<span>Next run in <b data-bb-cd>${esc(ui.untilText(untilNext()))}</b></span></p>`
        + `<button type="button" class="bb-btn is-go" data-back data-bb-leave aria-label="Leave">${ui.icon('chevron-left')}<span>Leave</span></button></div>`)
    + `</div>`;
}
function cardPause(s) {
  return `<div class="bb-card bb-pause-card" role="dialog" aria-label="Paused"><h2 class="bb-h">Paused</h2>`
    + `<div class="bb-row"><button type="button" class="bb-btn is-go" data-bb-resume>${ui.icon('play-fill')}<span>Resume</span></button>`
    + `<button type="button" class="bb-btn" data-bb-quit>${ui.icon('close')}<span>End run</span></button></div>`
    + pauseGoalsHTML(s) + `</div>`;
}

// ============================================================================ Challenges (core/blitz-challenges.js)
// a challenge's row: its mark, its words, where it stands (a value against the target and a bar, ✓ once reached, or NEW)
function goalRowHTML(slot, {value, total, isNew, label}) {
  const n = CH.targetOf(slot), done = !isNew && total >= n, pct = Math.min(100, total / n * 100);
  return `<li class="bb-g${done ? ' is-done' : ''}" data-bb-g="${slot.id}"><span class="bb-gi" aria-hidden="true">${goalIcon(slot.id)}</span>`
    + `<span class="bb-g-w" aria-hidden="true"><b>${esc(CH.wordOf(slot, true))}</b>${isNew ? '' : `<i class="bb-bar is-thin"><i style="width:${pct.toFixed(1)}%"></i></i>`}</span>`
    + (isNew ? `<em class="bb-new" aria-hidden="true">NEW</em>` : `<span class="bb-g-v" aria-hidden="true">${done ? CHECK : ''}${nf(Math.min(total, n))}/${nf(n)}</span>`)
    + `<span class="sr-only">${esc(label)}</span></li>`;
}
// the run so far against its challenges (Pause)
function pauseGoalsHTML(s) {
  if (!s.goals || !s.run) return '';
  const pr = CH.progress(s.goals, B.tallyOf(s.run));
  return `<div class="bb-pg" role="group" aria-label="Challenges this run"><p class="bb-pg-h">This run</p><ul class="bb-gl">`
    + pr.map(p => goalRowHTML(p.slot, {value: p.value, total: p.total, label: `${CH.wordOf(p.slot)}: ${p.done ? 'done' : CH.CATALOG[p.slot.id].k === 'run' ? `${nf(p.value)} this run` : `${nf(p.total)} of ${nf(p.target)}`}.`})).join('')
    + `</ul><p class="bb-note is-small">Challenges count when the run ends.</p></div>`;
}
// The run's card: the level (it opens the Challenges card), what this run finished, the three as they now stand
function goalsBlockHTML(s) {
  const res = s.result;
  if (res && res.test) return `<div class="bb-gr"><p class="bb-note is-small">Test play: this run isn’t banked, posted or counted.</p></div>`;
  if (res && res.saved === false) return `<div class="bb-gr"><p class="bb-note is-small">This phone couldn’t save this run, so its coins and challenges didn’t count.</p></div>`;
  const g = res && res.goals, key = s.resultKey || B.profileKey(), rec = B.load(key), st = CH.state(rec.ch, key), i = lvInfo(st);
  const m = s.run ? B.tallyOf(s.run) : {}, gained = g ? g.xp - g.xp0 : 0;
  // the bar fills from before the run to now (from nothing after a level up)
  const from = g && g.lv === g.lv0 ? lvInfo({lv: g.lv0, xp: g.xp0}).pct : 0;
  let h = `<div class="bb-gr" role="group" aria-label="Challenges">`
    + `<button type="button" class="bb-gr-h" data-bb-goals aria-label="${esc(`Level ${i.L}, ${i.title}${gained ? `, ${gained} XP this run` : ''}: ${nf(i.into)} of ${nf(i.nx)} XP to level ${i.L + 1}. Challenges`)}">`
    + `<span class="bb-badge is-s" aria-hidden="true">${i.L}</span><b aria-hidden="true">${esc(i.title)}</b>`
    + `<small aria-hidden="true">${gained ? `+${nf(gained)} XP · ` : ''}${nf(i.into)}/${nf(i.nx)}</small>`
    + `<i class="bb-bar" aria-hidden="true"><i data-bb-fill="${i.pct.toFixed(1)}" style="width:${(ui.RM ? i.pct : from).toFixed(1)}%"></i></i></button>`;
  if (g && g.done.length) {
    const sum = g.done.reduce((a, d) => a + d.xp, 0), words = g.done.map(d => d.short);
    const vis = g.done.length === 1 ? `Done: ${words[0]}` : `${g.done.length} done: ${words.join(', ')}`;
    h += `<p class="bb-gr-done"><span class="sr-only">${esc(`Done this run: ${g.done.map(d => d.word).join('; ')}. ${sum} XP.`)}</span>${CHECK}<span aria-hidden="true">${esc(vis)} · +${nf(sum)} XP</span></p>`;
  }
  h += `<ul class="bb-gl">` + st.a.map((slot, j) => {
    const c = CH.CATALOG[slot.id], isNew = !g || g.fresh.includes(j) || g.start[j] !== slot.id, v = CH.valueOf(slot.id, m), n = CH.targetOf(slot);
    const total = c.k === 'run' ? v : slot.p;
    const label = isNew ? `New: ${CH.wordOf(slot)}.` : c.k === 'run' ? `${CH.wordOf(slot)}: ${nf(v)} this run, best ${nf(slot.p)}.` : `${CH.wordOf(slot)}: ${nf(slot.p)} of ${nf(n)}.`;
    return goalRowHTML(slot, {value: v, total, isNew, label});
  }).join('') + `</ul></div>`;
  return h;
}
// The level-up card (before the run's card): the new level, what it paid, a look to put on, what's next
function cardLevel(s) {
  const g = s.result.goals, ups = g.ups, top = ups[ups.length - 1], key = s.resultKey || B.profileKey(), rec = B.load(key);
  const sum = ups.reduce((a, u) => ({coins: a.coins + u.coins, head: a.head + u.head, wind: a.wind + u.wind}), {coins: 0, head: 0, wind: 0});
  const items = ups.map(u => u.item).filter(Boolean), nx = CH.rewardsOf(top.l + 1);
  const row = (sw, b, small, act = '') => `<li class="bb-item"><span class="bb-sw" aria-hidden="true">${sw}</span><span class="bb-item-nm"><b>${b}</b>${small ? `<small>${esc(small)}</small>` : ''}</span>${act}</li>`;
  let rows = '';
  if (sum.coins) rows += row(`<i class="bb-coin is-big"></i>`, `+${nf(sum.coins)} coins`, 'For the shop');
  if (sum.head) rows += row(GEAR_ICON.head, `Head Start ×${sum.head}`, SHOP.ITEMS.head.line);
  if (sum.wind) rows += row(GEAR_ICON.wind, `Second Wind ×${sum.wind}`, SHOP.ITEMS.wind.line);
  items.forEach(what => {
    const kind = what.split(':')[0], on = rec.shop[kind] === what.slice(kind.length + 1);
    const x = kind === 'suit' ? SHOP.suitOf(what.slice(5)) : SHOP.flameOf(what.slice(6));
    const act = on ? `<span class="bb-tag is-on">${ui.icon('check')}<span>On</span></span>`
      : `<button type="button" class="bb-buy is-wear" data-bb-lvwear="${what}" aria-label="${esc(`Put on ${x.name}`)}">${kind === 'suit' ? 'Wear' : 'Use'}</button>`;
    rows += row(kind === 'suit' ? suitSW(x) : flameSVG(x), esc(x.name), 'Levels only', act);
  });
  const doneN = g.done.length;
  return `<div class="bb-card bb-board-card bb-up" role="dialog" aria-labelledby="bb-up-h">`
    + `<p class="bb-up-k">LEVEL UP${ups.length > 1 ? ` ×${ups.length}` : ''}</p>`
    + `<div class="bb-up-b" aria-hidden="true"><span class="bb-badge is-xl">${top.l}</span></div>`
    + `<h2 class="bb-h bb-up-h" id="bb-up-h">${esc(top.title)}</h2>`
    + `<p class="bb-up-s">Level ${top.l}${doneN ? ` · ${doneN === 1 ? '1 challenge' : `${doneN} challenges`} done this run` : ''}</p>`
    + `<ul class="bb-items bb-up-r" data-bb-uprows>${rows}</ul>`
    + `<p class="bb-up-n">Next: Level ${top.l + 1} · ${esc(CH.titleOf(top.l + 1))} · ${nf(nx.coins)} coins</p>`
    + `<button type="button" class="bb-btn is-go" data-bb-lvdone>${ui.icon('chevron-right')}<span>Continue</span></button>`
    + `</div>`;
}
// The Challenges card: the level and its bar, then Challenges (the three, a swap a day) or Levels (every title and reward)
const GOAL_TABS = [['goals', 'Challenges'], ['levels', 'Levels']];
function cardGoals(s) {
  const tab = s.goalTab === 'levels' ? 'levels' : 'goals', key = B.profileKey(), r = B.load(key), i = lvInfo(r.ch);
  return `<div class="bb-card bb-board-card bb-goals-card" role="dialog" aria-label="Challenges">`
    + `<div class="bb-goals-top"><span class="bb-badge" aria-hidden="true">${i.L}</span><span class="bb-goals-t"><b>${esc(i.title)}</b>`
    + `<small>${nf(i.into)} / ${nf(i.nx)} XP to level ${i.L + 1}</small><i class="bb-bar" aria-hidden="true"><i style="width:${i.pct.toFixed(1)}%"></i></i>`
    + `<small class="bb-goals-next">Next: ${esc(rewardWords(CH.rewardsOf(i.L + 1)))}</small></span></div>`
    + `<div class="bb-tabs" role="tablist" aria-label="Challenges">`
    + GOAL_TABS.map(([k, w]) => `<button type="button" role="tab" class="bb-tab" id="bb-gtab-${k}" aria-controls="bb-goalrows" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" data-bb-gtab="${k}">${w}</button>`).join('')
    + `</div><div class="bb-board" id="bb-goalrows" role="tabpanel" tabindex="0" aria-labelledby="bb-gtab-${tab}" data-bb-goalrows>${goalsBody(tab, r, key)}</div>`
    + `<button type="button" class="bb-btn" data-bb-goals-done>${ui.icon('chevron-left')}<span>Back</span></button>`
    + `</div>`;
}
function goalsBody(tab, r, key) {
  if (tab === 'levels') {
    const L = r.ch.lv, top = Math.max(20, L + 5);
    return `<ol class="bb-items bb-lvls">` + Array.from({length: top}, (_, k) => {
      const l = k + 1, w = l === 1 ? 'Where everyone starts' : rewardWords(CH.rewardsOf(l)), state = l < L ? 'is-past' : l === L ? 'is-now' : '';
      return `<li class="bb-item ${state}" aria-label="${esc(`Level ${l}, ${CH.titleOf(l)}${l > 1 ? `, at ${nf(CH.xpAt(l))} XP: ${w}` : ''}${l < L ? '. Reached' : l === L ? '. You are here' : ''}`)}"${l === L ? ' data-bb-lvnow' : ''}>`
        + `<span class="bb-badge is-s" aria-hidden="true">${l < L ? CHECK : l}</span><span class="bb-item-nm" aria-hidden="true"><b>${esc(CH.titleOf(l))}</b>`
        + `<small>${l > 1 ? `${nf(CH.xpAt(l))} XP · ` : ''}${esc(w)}</small></span></li>`;
    }).join('') + `</ol>`;
  }
  const st = CH.state(r.ch, key), canSwap = CH.canSwap(r.ch);
  return `<ul class="bb-items">` + st.a.map((slot, j) => {
    const c = CH.CATALOG[slot.id], n = CH.targetOf(slot), xp = CH.XP[slot.t - 1];
    const where = c.k === 'run' ? (slot.p ? `Best ${nf(slot.p)} of ${nf(n)}` : 'Not yet') : `${nf(slot.p)} of ${nf(n)}`;
    const act = canSwap ? `<button type="button" class="bb-buy is-wear bb-swap" data-bb-swap="${j}" aria-label="${esc(`Swap ${CH.wordOf(slot)} for another challenge`)}">Swap</button>`
      : `<button type="button" class="bb-buy bb-swap" disabled aria-label="Swap: next free swap tomorrow">Swapped today</button>`;
    return `<li class="bb-item bb-gitem" data-bb-gitem="${j}"><span class="bb-sw" aria-hidden="true">${goalIcon(slot.id)}</span>`
      + `<span class="bb-item-nm"><b>${esc(CH.wordOf(slot))}</b><small>${esc(where)} · +${xp} XP</small><small class="bb-help">${esc(CH.helpOf(slot))}</small></span>${act}</li>`;
  }).join('') + `</ul><p class="bb-note is-small">Three at a time; a finished one is replaced when the run ends. A Head Start’s yards, and anything during it, don’t count. One free swap a day. ${plural(r.runs, 'run')}, ${plural(r.coins, 'coin')} banked.</p>`;
}
function openGoals(s) { if (s.mode !== 'title' && s.mode !== 'over') return; s.goalsFrom = s.mode; setMode(s, 'goals'); }
function closeGoals(s) { if (s.mode !== 'goals') return; s.focusBoard = 'goals'; setMode(s, s.goalsFrom === 'over' && s.run ? 'over' : 'title'); }
function setGoalTab(s, tab, focus) {
  if (s.mode !== 'goals' || !GOAL_TABS.some(([k]) => k === tab)) return;
  s.goalTab = tab;
  s.el.querySelectorAll('[data-bb-gtab]').forEach(b => { const on = b.dataset.bbGtab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
  const rows = s.el.querySelector('[data-bb-goalrows]');
  if (rows) { rows.setAttribute('aria-labelledby', 'bb-gtab-' + tab); rows.innerHTML = goalsBody(tab, B.load(), B.profileKey()); scrollLevels(rows); }
}
// (Levels opens at the level you're on)
function scrollLevels(rows) {
  const now = rows.querySelector('[data-bb-lvnow]');
  rows.scrollTop = now ? Math.max(0, now.offsetTop - rows.offsetTop - rows.clientHeight / 2 + now.offsetHeight / 2) : 0;
}
// a swap takes two taps: Swap, then Sure? (for 3 s; arming one puts any other back)
function disarm(b) {
  clearTimeout(b._t);
  if (!b.dataset.armed) return;
  delete b.dataset.armed; b.textContent = 'Swap'; b.setAttribute('aria-label', b.dataset.label || 'Swap');
}
function doSwap(s, b) {
  const i = Number(b.dataset.bbSwap);
  if (!b.dataset.armed) {
    s.el.querySelectorAll('[data-bb-swap][data-armed]').forEach(disarm);
    b.dataset.label = b.getAttribute('aria-label') || 'Swap';
    b.dataset.armed = '1'; b.textContent = 'Sure?'; b.setAttribute('aria-label', 'Sure? Tap again to swap');
    clearTimeout(b._t); b._t = setTimeout(() => disarm(b), 3000);
    return;
  }
  disarm(b);
  const res = CH.swap(i, B.profileKey());
  if (!res.ok) {
    ui.toast(res.why === 'storage' ? 'This phone couldn’t save that, so nothing changed.' : res.why === 'used' ? 'Your swap for today is used. Another tomorrow.' : 'That can’t be swapped.');
    if (res.why === 'used') { const rows = s.el.querySelector('[data-bb-goalrows]'); if (rows) rows.innerHTML = goalsBody('goals', B.load(), B.profileKey()); }
    return;
  }
  const rows = s.el.querySelector('[data-bb-goalrows]');
  if (rows) {
    rows.innerHTML = goalsBody('goals', res.rec, B.profileKey());
    const li = rows.querySelector(`[data-bb-gitem="${i}"]`);
    if (li) { li.classList.add('is-new'); li.tabIndex = -1; li.focus({preventScroll: true}); }
  }
  ui.announce(`Swapped. New challenge: ${CH.wordOf(res.slot)}.`);
}
// While he runs: each challenge reached shows once, a toast under the floor line (a preview: it counts when the run ends)
function goalsTick(s) {
  const run = s.run;
  if (!s.goals || !run || run.phase !== 'run') return;
  if (run.t - (s.goalT || 0) >= 0.25) {
    s.goalT = run.t;
    CH.progress(s.goals, B.tallyOf(run)).forEach((p, i) => { if (p.done && !s.goalsShown.has(i)) { s.goalsShown.add(i); s.toastQ.push(p.slot); } });
  }
  pumpToast(s);
}
function pumpToast(s) {
  if (s.toastOn || !s.toastQ.length || s.mode !== 'play' || !s.run || s.run.phase !== 'run') return;
  const slot = s.toastQ.shift(), el = s.el.querySelector('[data-bb-done]'), xp = CH.XP[slot.t - 1];
  if (!el) return;
  el.innerHTML = `<span class="sr-only">Challenge done: ${esc(CH.wordOf(slot))}. ${xp} XP.</span>`
    + `<span class="bb-done-p" aria-hidden="true"><i class="bb-done-ck">${CHECK}</i><em>DONE</em><b>${esc(CH.wordOf(slot, true))}</b><strong>+${xp} XP</strong></span>`;
  el.classList.add('is-on'); s.toastOn = true;
  s.snd.play('goal'); buzz(s, 'success');
  clearTimeout(s.toastT);
  s.toastT = setTimeout(() => { el.classList.remove('is-on'); s.toastT = setTimeout(() => { s.toastOn = false; if (!s.dead) pumpToast(s); }, 450); }, 2200);
}
function clearToasts(s) {
  clearTimeout(s.toastT); s.toastOn = false; s.toastQ = [];
  const el = s.el.querySelector('[data-bb-done]');
  if (el) { el.classList.remove('is-on'); el.textContent = ''; }
}
// an open challenge this run (one not reached yet): its unseen events get a cue
const openGoal = (s, id) => !!(s.goals && s.goals.a.some((x, i) => x.id === id && !s.goalsShown.has(i)));

// ============================================================================ Sizing
function size(s) {
  // (layout sizes, not the bounding box: a turned phone's portrait lock rotates the whole app)
  const W = Math.max(200, s.el.clientWidth || 0), Hc = Math.max(240, s.el.clientHeight || 0);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  s.cv.width = Math.round(W * dpr); s.cv.height = Math.round(Hc * dpr);
  s.cv.style.width = W + 'px'; s.cv.style.height = Hc + 'px';
  // the band fits the height, but never shows less than 240 units across: a narrow phone gets a shorter band, the room
  // above and below painted with the scenery (240: about a second and a half ahead of him at the start)
  s.sc = Math.min(Hc / B.H, W / 240);
  s.oy = Math.max(0, (Hc - B.H * s.sc) * 0.5);
  s.W = W; s.Hc = Hc; s.dpr = dpr;
  s.vw = W / s.sc;
  // (where the floor line is, for the challenge toast under it: nothing hazardous ever goes below it)
  s.el.style.setProperty('--bb-floor', `${(s.oy + B.FLOOR * s.sc).toFixed(1)}px`);
  s.el.style.setProperty('--bb-hc', `${Hc}px`);
  if (s.run) s.run.vw = s.vw;
}

// ============================================================================ Particles
// (haptics only for a touch player: a phone buzzes, a mouse click never asks for it)
const buzz = (s, kind) => { if (s.touch) ui.haptic(kind); };
function burst(s, n, mk) { for (let i = 0; i < n; i++) s.fx.push(mk(i)); if (s.fx.length > 500) s.fx.splice(0, s.fx.length - 500); }
const rnd = (a, b) => a + Math.random() * (b - a);
function smash(s, x) {
  // the wall gives: bricks fly, dust, a flash and a shake
  s.wallGone = true;
  burst(s, 60, () => ({k: 'brick', x: x + rnd(0, 22), y: rnd(B.CEIL + 10, B.FLOOR - 6), vx: rnd(120, 420), vy: rnd(-380, 60), r: rnd(-6, 6), vr: rnd(-9, 9), life: rnd(1.2, 2.2), max: 2.2, c: A.BRICK[Math.floor(Math.random() * A.BRICK.length)], w: rnd(5, 10), h: rnd(3, 6)}));
  burst(s, 26, () => ({k: 'smoke', x: x + rnd(0, 26), y: rnd(B.FLOOR - 140, B.FLOOR), vx: rnd(20, 120), vy: rnd(-40, 10), life: rnd(0.8, 1.4), max: 1.4, r0: rnd(8, 18), c: '200,180,170'}));
  s.flash = 0.9; shake(s, 9);
  buzz(s, 'medium');
}
function shake(s, a) { if (!ui.RM) s.shake = Math.max(s.shake, a); }
// Where his jetpack's nozzle is (world units) and which way its flame points: the frame's own `nz` (where the sheet's
// flame left the pack, tools/blitz/sprites/sheets_v3.py) carried through its anchor, scale and turn as SP.draw does;
// an older atlas's hover frame by NOZZLE; the drawn rig's by a fixed offset.
const NOZZLE = [45, 60], NOZZLE_ANG = Math.atan2(31, -27); // (the flame's line out of it, down and back, in the frame)
const heroOf = s => (s.hero && SP.ready(s.hero) ? s.hero : 'runner');
function nozzleAt(s, px, y) {
  const H = heroOf(s), k = SP.ready(H) ? SP.scaleOf(H, RUN_H) : 0;
  const F = SP.anim(H, s.pose === 'takeoff' ? 'glide' : s.pose || 'glide'), f = F[Math.min(F.length - 1, s.poseI || 0)] || SP.anim(H, 'glide')[0];
  const nz = f && f.nz ? f.nz : SP.anim(H, 'hover').length ? [NOZZLE[0], NOZZLE[1], NOZZLE_ANG] : null;
  const g = nz && (f.nz ? f : SP.anim(H, 'hover')[0]);
  if (!g || !k || !['hover', 'glide', 'fly', 'takeoff'].includes(s.pose)) { s.nzAng = NOZZLE_ANG; return [px - 9 * B.SIZE, y - 13 * B.SIZE]; }
  const lx = (nz[0] - g.ax) * k, ly = (nz[1] - g.ay) * k + RUN_H * 0.5, r = s.rot || 0;
  s.nzAng = nz[2];
  return [px + lx * Math.cos(r) - ly * Math.sin(r), y - RUN_H * 0.5 + lx * Math.sin(r) + ly * Math.cos(r)];
}
function exhaust(s, dt) {
  const run = s.run, p = run.p;
  if (!p.thrust || run.veh || run.phase !== 'run') return;
  s.exT = (s.exT || 0) + dt;
  const [nx, ny] = nozzleAt(s, run.x + B.playerX(run.vw), p.y);
  while (s.exT > 0.012) {
    s.exT -= 0.012;
    // the jetpack's exhaust: sparks of flame and puffs of smoke out of its nozzle, down and back (his sprite carries its
    // own flame)
    const flame = Math.random() < 0.55, cols = s.flame && s.flame.id !== 'classic' ? A.flameCols(s.flame, s.clock) : null;
    s.fx.push(flame
      ? {k: 'flame', x: nx + rnd(-2, 2), y: ny + rnd(0, 3), vx: -run.speed * 0.15 - rnd(20, 90), vy: rnd(200, 360), life: rnd(0.12, 0.22), max: 0.22, r0: rnd(2, 3.4),
        ca: cols ? `rgb(${cols[0]})` : null, cb: cols ? `rgb(${cols[1]})` : null}
      : {k: 'smoke', x: nx + rnd(-3, 3), y: ny + 6 * B.SIZE + rnd(0, 4), vx: -run.speed * 0.35 + rnd(-40, 0), vy: rnd(60, 140), life: rnd(0.35, 0.6), max: 0.6, r0: rnd(2.5, 4.5), c: '215,215,222'});
  }
}
// Embers and smoke off each flaming football in flight, and smoke off him for a moment after one's caught him.
function embers(s, dt) {
  const run = s.run;
  s.emT = (s.emT || 0) + dt;
  const n = Math.floor(s.emT / 0.03);
  s.emT -= n * 0.03;
  for (let i = 0; i < n; i++) {
    for (const e of run.ents) {
      if (e.k !== 'ball' || e.state !== 'fly' || e.fx > run.x + s.vw + 30) continue;
      const fly = run.speed + (e.v || B.fireSpeed(run.dist));
      s.fx.push(Math.random() < 0.6
        ? {k: 'spark', x: e.fx + rnd(10, 40) * B.SIZE, y: e.y + rnd(-6, 6) * B.SIZE, vx: fly * 0.55 + rnd(-30, 30), vy: rnd(-50, 40), life: rnd(0.2, 0.45), max: 0.45, c: Math.random() < 0.5 ? '#FFB21E' : '#FF6A1A'}
        : {k: 'smoke', x: e.fx + rnd(40, 70) * B.SIZE, y: e.y + rnd(-5, 5) * B.SIZE, vx: fly * 0.4 + rnd(-20, 20), vy: rnd(-50, -10), life: rnd(0.35, 0.6), max: 0.6, r0: rnd(3, 6), c: '64,58,56'});
    }
    if (s.scorch > 0 && run.phase !== 'run') {
      const x = run.x + B.playerX(run.vw), y = run.p.y - rnd(10, 40);
      s.fx.push(Math.random() < 0.35
        ? {k: 'flame', x: x + rnd(-8, 8), y, vx: rnd(-30, 30), vy: rnd(-90, -40), life: rnd(0.15, 0.3), max: 0.3, r0: rnd(2, 4)}
        : {k: 'smoke', x: x + rnd(-8, 8), y, vx: rnd(-20, 20), vy: rnd(-70, -30), life: rnd(0.5, 0.9), max: 0.9, r0: rnd(3, 6), c: '80,74,70'});
    }
  }
  if (s.scorch > 0) s.scorch = Math.max(0, s.scorch - dt);
}
// What sounds as long as it lasts: the jetpack while he holds (the Eagle's boost too), a ride's motor; and the
// first-down line's beam as it comes on (the core says when the warning starts; the beam is its warning's end).
function sounds(s) {
  const run = s.run, v = run.veh && run.veh.kind;
  s.snd.engine(run.phase !== 'run' ? null : v && v !== 'eagle' ? 'motor' : 'jet', run.p.thrust, run.speed);
  for (const e of run.ents) {
    if (e.k !== 'laser' || e.beamed || run.t - e.t0 < e.warn) continue;
    e.beamed = true;
    if (!(run.t - (s.beamAt || -9) < 0.4)) { s.beamAt = run.t; s.snd.play('beam'); }
  }
}
function stepFx(s, dt) {
  for (const f of s.fx) {
    f.life -= dt;
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.k === 'brick' || f.k === 'debris') { f.vy += 1100 * dt; if (f.y > B.FLOOR - 1) { f.y = B.FLOOR - 1; f.vy *= -0.35; f.vx *= 0.7; } }
    if (f.k === 'smoke') { f.vx *= 1 - dt * 1.5; f.vy -= 30 * dt; }
    if (f.r != null) f.r += (f.vr || 0) * dt;
  }
  s.fx = s.fx.filter(f => f.life > 0);
}
function drawFx(ctx, s) {
  for (const f of s.fx) {
    const a = Math.max(0, Math.min(1, f.life / (f.max * 0.5)));
    ctx.globalAlpha = a;
    if (f.k === 'brick' || f.k === 'debris') { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.r); ctx.fillStyle = f.c; ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); ctx.fillStyle='rgba(255,240,216,.3)';ctx.fillRect(-f.w/2,-f.h/2,f.w,1); ctx.restore(); }
    else if (f.k === 'smoke') { const k = 1 - f.life / f.max; ctx.globalAlpha = a * 0.25; ctx.fillStyle = `rgb(${f.c})`; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (1 + k * 1.6), 0, Math.PI * 2); ctx.fill(); }
    else if (f.k === 'flame') { ctx.fillStyle = f.life > 0.12 ? (f.ca || '#FFE27A') : (f.cb || '#FF8A1E'); ctx.beginPath(); ctx.arc(f.x, f.y, f.r0, 0, Math.PI * 2); ctx.fill(); }
    else if (f.k === 'spark') { ctx.fillStyle = f.c || '#FFE27A';const r=2.8*a;ctx.beginPath();ctx.moveTo(f.x-r,f.y);ctx.lineTo(f.x-.5,f.y-.5);ctx.lineTo(f.x,f.y-r);ctx.lineTo(f.x+.5,f.y-.5);ctx.lineTo(f.x+r,f.y);ctx.lineTo(f.x+.5,f.y+.5);ctx.lineTo(f.x,f.y+r);ctx.lineTo(f.x-.5,f.y+.5);ctx.closePath();ctx.fill(); }
    else if (f.k === 'dust') { ctx.globalAlpha = a * 0.6; ctx.fillStyle = f.c || '#d9d2c6'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (1.6 - a * 0.6), 0, Math.PI * 2); ctx.fill(); }
    else if (f.k === 'ring') { const k = 1 - f.life / f.max; ctx.strokeStyle = f.c; ctx.lineWidth = 2 * (1 - k); ctx.beginPath(); ctx.arc(f.x, f.y, 6 + k * 40, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}

// ============================================================================ Events from the run
function takeEvents(s) {
  const run = s.run, px = run.x + B.playerX(run.vw);
  for (const e of run.ev) {
    const snd = s.snd;
    if (e.k === 'skim') { if (openGoal(s, 'skim')) { snd.play('skim'); if (!ui.RM) burst(s, 3, () => ({k: 'spark', x: px + rnd(-6, 10), y: run.p.y - 34 * B.SIZE + rnd(-6, 6), vx: rnd(-40, 80), vy: rnd(-90, 10), life: 0.3, max: 0.3, c: '#FFFFFF'})); } }
    else if (e.k === 'sweep') { if (openGoal(s, 'sweep') && !ui.RM) burst(s, 1, () => ({k: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.45, max: 0.45, c: '#FFD23F'})); }
    else if (e.k === 'smash') { smash(s, e.x); hint(s, !run.headYd); snd.play('smash'); } // (a Head Start flies him: the banner after it says when to hold)
    else if (e.k === 'coin') { if(!ui.RM) burst(s,1,()=>({k:'ring',x:e.x,y:e.y,vx:0,vy:-12,life:.25,max:.25,c:'#ffe7a1'})); s.coinPop = 1; snd.play('coin'); burst(s, 4, () => ({k: 'spark', x: e.x, y: e.y, vx: rnd(-60, 60), vy: rnd(-80, 30), life: 0.3, max: 0.3, c: '#FFE27A'})); }
    else if (e.k === 'land') {
      snd.play('thud', {k: Math.min(1, e.v / 900) * 0.6});
      burst(s, 8, i => ({k: 'dust', x: px + (i < 4 ? -1 : 1) * rnd(2, 10), y: B.FLOOR - 2, vx: (i < 4 ? -1 : 1) * rnd(20, 60) - run.speed * 0.3, vy: rnd(-30, -6), life: 0.4, max: 0.4, r0: rnd(2, 4)}));
    }
    else if (e.k === 'mount') {
      { const k = (run.veh && rideSheetOf(run)) || e.kind; banner(s, VEH_NAME[k], VEH_HINT[k]); } buzz(s, 'success'); snd.play('mount');
      burst(s, 1, () => ({k: 'ring', x: px, y: run.p.y - 20, vx: 0, vy: 0, life: 0.5, max: 0.5, c: '#FFD23F'}));
    } else if (e.k === 'crash') {
      shake(s, 7); s.flash = 0.5; buzz(s, 'warning'); snd.play('crash');
      const col = e.kind === 'eagle' ? ['#F4EFE6', '#8E2A1E', '#C9962E'] : e.kind === 'buggy' ? ['#C8202E', '#5A606C', '#2A2D33'] : ['#C8402A', '#E8E8E8', '#2A2D33'];
      burst(s, 34, () => ({k: 'debris', x: e.x + rnd(-20, 20), y: e.y - rnd(4, e.kind === 'eagle' ? 50 : 30), vx: rnd(-120, 260), vy: rnd(-420, -60), r: 0, vr: rnd(-12, 12), life: rnd(0.9, 1.6), max: 1.6, c: col[Math.floor(Math.random() * 3)], w: rnd(3, 9), h: rnd(2, 6)}));
      burst(s, 18, () => ({k: 'smoke', x: e.x + rnd(-20, 20), y: e.y - rnd(0, 50), vx: rnd(-30, 60), vy: rnd(-60, 0), life: rnd(0.6, 1.1), max: 1.1, r0: rnd(6, 14), c: '90,90,95'}));
      burst(s, 14, () => ({k: 'flame', x: e.x + rnd(-14, 14), y: e.y - rnd(0, 40), vx: rnd(-80, 80), vy: rnd(-120, 40), life: rnd(0.2, 0.4), max: 0.4, r0: rnd(3, 6)}));
      banner(s, 'Wrecked!', 'Keep going');
    } else if (e.k === 'hit') {
      shake(s, 10); s.flash = 0.6; buzz(s, 'error'); snd.play(e.why === 'zap' ? 'zap' : 'hit');
      if (e.why === 'fire') s.scorch = 1.6;
    }
    else if (e.k === 'burst') {
      // the ball bursts on him: a puff of fire, embers, smoke
      snd.play('burst');
      burst(s, 22, () => ({k: 'flame', x: e.x + rnd(-8, 8), y: e.y + rnd(-8, 8), vx: rnd(-160, 160), vy: rnd(-180, 120), life: rnd(0.25, 0.5), max: 0.5, r0: rnd(3, 7)}));
      burst(s, 16, () => ({k: 'spark', x: e.x, y: e.y, vx: rnd(-220, 220), vy: rnd(-240, 120), life: rnd(0.3, 0.7), max: 0.7, c: Math.random() < 0.5 ? '#FFB21E' : '#FFE27A'}));
      burst(s, 12, () => ({k: 'smoke', x: e.x + rnd(-10, 10), y: e.y + rnd(-10, 6), vx: rnd(-40, 60), vy: rnd(-70, -10), life: rnd(0.7, 1.2), max: 1.2, r0: rnd(5, 11), c: '70,62,58'}));
    }
    else if (e.k === 'thud') { shake(s, 4); snd.play('thud', {k: 0.8}); burst(s, 6, () => ({k: 'dust', x: px + rnd(-8, 8), y: B.FLOOR - 2, vx: rnd(-40, 40), vy: rnd(-40, -10), life: 0.5, max: 0.5, r0: rnd(3, 5)})); }
    else if (e.k === 'zone') { const sc = B.SCENES[e.sc]; s.zoneShown = e.sc; s.zoneAt = run.t; banner(s, sc.name, sc.tag, true); snd.play('zone'); }
    else if (e.k === 'warn') snd.play('ballWarn');
    else if (e.k === 'fire') snd.play('whoosh');
    else if (e.k === 'laser') snd.play('lineWarn');
    else if (e.k === 'hop') snd.play('hop');
    else if (e.k === 'boost') { banner(s, 'Head Start', `${SHOP.ITEMS.head.yards} yards`); snd.play('boost'); shake(s, 4); buzz(s, 'medium'); }
    else if (e.k === 'boostEnd') {
      // his turn: a banner, unless a place was just announced (a Head Start ends as he reaches the Practice Field): then
      // the hint under him, so the place's name stays up, and the words read out once it has been
      if (run.t - (s.zoneAt == null ? -9 : s.zoneAt) < 1.7) {
        hint(s, true, 2.5);
        clearTimeout(s.turnT); s.turnT = setTimeout(() => { if (!s.dead && s.mode === 'play') ui.announce('Your turn. Hold to fly'); }, 1300);
      } else banner(s, 'Your turn', 'Hold to fly');
      hud(s, true);
    }
    else if (e.k === 'wind') {
      // a Second Wind saves him: it's used up (on the phone), a gold ring, and up he goes
      SHOP.useItem('wind', runKey(s));
      shake(s, 6); s.flash = 0.35; buzz(s, 'success'); snd.play('wind');
      burst(s, 2, i => ({k: 'ring', x: e.x, y: e.y - 20 * B.SIZE, vx: 0, vy: 0, life: 0.5 + i * 0.25, max: 0.5 + i * 0.25, c: '#FFD23F'}));
      burst(s, 18, () => ({k: 'spark', x: e.x + rnd(-12, 12), y: e.y - rnd(10, 50), vx: rnd(-160, 160), vy: rnd(-240, 40), life: rnd(0.3, 0.6), max: 0.6, c: '#FFE27A'}));
      banner(s, 'Second Wind', 'Back in it');
      hud(s, true);
    }
    else if (e.k === 'over') finish(s);
  }
  run.ev.length = 0;
}
function banner(s, big, small, zone = false) {
  const b = s.el.querySelector('[data-bb-banner]');
  if (!b) return;
  b.innerHTML = `${zone ? '<i>NOW ENTERING</i>' : ''}<b>${esc(big)}</b>${small ? `<small>${esc(small)}</small>` : ''}`;
  b.classList.remove('is-on'); void b.offsetWidth; b.classList.add('is-on');
  clearTimeout(s.bannerT); s.bannerT = setTimeout(() => b.classList.remove('is-on'), 1700);
  ui.announce(`${big}${small ? '. ' + small : ''}`);
}
// the hold hint under him: on for its first seconds (or `secs` from now)
function hint(s, on, secs) { const h = s.el.querySelector('[data-bb-hint]'); if (h) h.classList.toggle('is-on', on); s.hintOn = on; s.hintUntil = on && secs && s.run ? s.run.t + secs : 3.2; }

// ============================================================================ Modes
function setMode(s, m) {
  if (m !== 'play') {
    // a fly key still down (or a finger) when play stops: never thrust after Resume, never press the card's buttons
    s.keys.forEach(k => s.swallow.add(k)); s.keys.clear(); s.ptrs.clear(); s.held = false;
  }
  s.mode = m;
  s.root.dataset.mode = m;
  const card = s.el.querySelector('[data-bb-card]');
  card.innerHTML = m === 'title' ? cardTitle(s) : m === 'over' ? cardOver(s) : m === 'paused' ? cardPause(s) : m === 'board' ? cardBoard(s) : m === 'shop' ? cardShop(s)
    : m === 'goals' ? cardGoals(s) : m === 'level' ? cardLevel(s) : '';
  card.hidden = !card.innerHTML;
  s.el.querySelector('[data-bb-pause]').hidden = m !== 'play';
  s.el.querySelector('[data-bb-back]').hidden = m === 'play';
  const go = card.querySelector(m === 'board' || m === 'shop' || m === 'goals' ? '[aria-selected="true"]' : m === 'level' ? '[data-bb-lvdone]' : s.focusBoard ? `[data-bb-${s.focusBoard}]` : '[data-bb-play], [data-bb-resume], [data-bb-leave]');
  if (m === 'goals' && s.goalTab === 'levels') { const rows = card.querySelector('[data-bb-goalrows]'); if (rows) scrollLevels(rows); }
  if (m === 'over') fillBar(s);
  if (go && (m !== 'title' || s.focusBoard)) setTimeout(() => { if (s.mode === m) go.focus({preventScroll: true}); }, 60);
  s.focusBoard = '';
  if (m !== 'play') s.snd.engine(null, false);
  if (m === 'paused') s.snd.suspend(); else s.snd.resume();
  hud(s, true);
}
// the run's card's level bar fills from before the run to now
function fillBar(s) {
  const f = s.el.querySelector('[data-bb-fill]');
  if (!f || ui.RM) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (f.isConnected) f.style.width = f.dataset.bbFill + '%'; }));
}
// the leaderboard opens over the title or the card, and Back goes back to it (the Leaderboard button focused)
function openBoard(s) { if (s.mode !== 'title' && s.mode !== 'over') return; s.boardFrom = s.mode; setMode(s, 'board'); }
function closeBoard(s) { if (s.mode !== 'board') return; s.focusBoard = 'board'; setMode(s, s.boardFrom === 'over' && s.run ? 'over' : 'title'); }
// the shop the same way (and the card it opened over shows what's changed: the coins, the Head Start switch)
function openShop(s) { if (s.mode !== 'title' && s.mode !== 'over') return; s.shopFrom = s.mode; setMode(s, 'shop'); }
function closeShop(s) { if (s.mode !== 'shop') return; s.focusBoard = 'shop'; setMode(s, s.shopFrom === 'over' && s.run ? 'over' : 'title'); }
function setShopTab(s, tab, focus) {
  if (s.mode !== 'shop' || !SHOP_TABS.some(([k]) => k === tab)) return;
  s.shopTab = tab;
  s.el.querySelectorAll('[data-bb-stab]').forEach(b => { const on = b.dataset.bbStab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
  const rows = s.el.querySelector('[data-bb-shoprows]');
  if (rows) { rows.setAttribute('aria-labelledby', 'bb-stab-' + tab); rows.innerHTML = shopBody(tab, B.load()); rows.scrollTop = 0; }
}
// after a purchase or a change: the list and the purse redrawn in place (the list keeps its scroll, focus goes to the
// item's own button again), what he wears put on
function shopChanged(s, what) {
  const rows = s.el.querySelector('[data-bb-shoprows]'), r = B.load();
  if (rows) {
    const top = rows.scrollTop;
    rows.innerHTML = shopBody(s.shopTab || 'gear', r); rows.scrollTop = top;
    const li = rows.querySelector(`[data-bb-item="${what}"]`), b = li && (li.querySelector('button:not([disabled])') || li);
    if (b) { if (b === li) li.tabIndex = -1; b.focus({preventScroll: true}); }
  }
  const purse = s.el.querySelector('[data-bb-purse]');
  if (purse) { purse.querySelector('b').textContent = nf(r.coins); purse.setAttribute('aria-label', `${plural(r.coins, 'coin')} to spend`); }
  looks(s);
}
const nameOf = what => (what === 'magnet' ? SHOP.MAGNET.name : SHOP.ITEMS[what] ? SHOP.ITEMS[what].name
  : what.startsWith('suit:') ? SHOP.suitOf(what.slice(5)).name : what.startsWith('hero:') ? SHOP.heroOf(what.slice(5)).name : SHOP.flameOf(what.slice(6)).name);
function doBuy(s, what) {
  const res = SHOP.buy(what);
  if (!res.ok) { ui.toast(res.why === 'storage' ? 'This phone couldn’t save that, so nothing was bought.' : res.why === 'coins' ? 'Not enough coins yet.' : 'You have that already.'); return; }
  s.snd.unlock(); s.snd.play('buy'); buzz(s, 'success');
  ui.announce(`Bought ${nameOf(what)}. ${plural(res.rec.coins, 'coin')} left.`);
  shopChanged(s, what);
}
function doEquip(s, what) {
  const res = SHOP.equip(what);
  if (!res.ok) { ui.toast(res.why === 'storage' ? 'This phone couldn’t save that.' : 'That isn’t yours yet.'); return; }
  ui.announce(`${nameOf(what)} on.`);
  shopChanged(s, what);
}
// What he wears and flies with, from this profile's record: the uniform (views/blitz-sprites.js recolours his sheets) and
// the flame style
function looks(s) {
  const r = B.load(), suit = SHOP.owns(r, 'suit:' + r.shop.suit) ? r.shop.suit : 'home', flame = SHOP.owns(r, 'flame:' + r.shop.flame) ? r.shop.flame : 'classic';
  const hero = SHOP.heroOf(SHOP.owns(r, 'hero:' + r.shop.hero) ? r.shop.hero : 'seven');
  SP.setSuit(SHOP.suitOf(suit));
  s.flame = SHOP.flameOf(flame);
  // the player on: his own sheet, loaded when he's put on (the red #7 until it's in)
  s.hero = hero.sheet;
  if (hero.sheet !== 'runner') SP.load(hero.sheet).then(ok => { if (ok && !s.dead && s.hero === hero.sheet) { clearTimeout(s.warmT); s.warmT = setTimeout(() => { if (!s.dead) SP.suitImage(hero.sheet); }, 30); } });
  // (the sheets loaded are recoloured one at a time, between frames, never mid-run)
  clearTimeout(s.warmT);
  let i = 0;
  const list = hero.sheet !== 'runner' ? SP.SHEETS.concat(hero.sheet) : SP.SHEETS;
  const next = () => { if (s.dead || i >= list.length) return; SP.suitImage(list[i++]); s.warmT = setTimeout(next, 40); };
  s.warmT = setTimeout(next, 30);
}
// the board as it comes in or changes: the rows (focus stays where it is) and the place by the Leaderboard button
function boardChanged(s) {
  if (s.dead) return;
  const rows = s.el.querySelector('[data-bb-rows]');
  if (rows && s.mode === 'board') rows.innerHTML = boardBody(s.boardTab === 'season' ? 'season' : 'today');
  // (the title, when today's run has changed under it: another phone's came in, a new day)
  if (s.mode === 'title' && s.daySig !== daySig()) { const a = document.activeElement, on = a && s.el.contains(a) && a.matches('[data-bb-board], [data-bb-shop], [data-bb-goals], [data-bb-share]') ? a : null;
    setMode(s, 'title'); if (on) { const b = s.el.querySelector(`[data-bb-${on.matches('[data-bb-board]') ? 'board' : on.matches('[data-bb-shop]') ? 'shop' : on.matches('[data-bb-share]') ? 'share' : 'goals'}]`); if (b) b.focus({preventScroll: true}); } }
  const place = s.el.querySelector('[data-bb-place]');
  if (place) { const t = placeText(); if (place.textContent !== t) place.textContent = t; }
  s.el.querySelectorAll('[data-bb-cd]').forEach(b => { const t = ui.untilText(untilNext()); if (b.textContent !== t) b.textContent = t; });
  const wallet = s.el.querySelector('[data-bb-wallet]');
  if (wallet) wallet.textContent = plural(B.load().coins, 'coin');
}
function start(s) {
  clearSelection();
  // one run a day (Test play: as many as Evan likes): today's begun before anything's used up, or no run
  const test = B.testing(), key = B.profileKey(), day = {};
  if (!test && todayOf().played) { setMode(s, s.mode === 'over' ? 'over' : 'title'); ui.toast(`Today’s run is in. Next run in ${ui.untilText(untilNext())}.`); return; }
  if (!test && !B.begin(day, key)) {
    if (!DEV.many) { ui.toast('This phone couldn’t start today’s run. Try again.'); return; }
    Object.assign(day, {day: B.dayNumber(), at: Date.now()});
  }
  // the shop's gear: the magnet's reach, a Head Start (switched on, and used up now: none if the phone can't save that), a
  // Second Wind (used up when it saves him); none of them in Test play
  const opts = SHOP.runOptions(B.load());
  if (test) { opts.head = 0; opts.wind = 0; } else if (opts.head && !SHOP.useItem('head')) opts.head = 0;
  s.run = B.newRun(undefined, s.vw, opts);
  s.run.key = key; // (whose run it is: banked there, its Second Wind taken from there, whatever another tab does)
  Object.assign(s.run, {test, day: day.day, at: day.at}); s.keptT = 0; // (the day it counts on)
  s.goals = CH.state(B.load(s.run.key).ch, s.run.key); s.goalsShown = new Set(); s.goalT = 0; clearToasts(s);
  s.zoneAt = null; s.hintUntil = 3.2; clearTimeout(s.turnT);
  s.fx = []; s.wallGone = false; s.zoneShown = 0; s.scorch = 0; s.beamAt = -9; s.result = null; s.held = false; s.keys.clear(); s.ptrs.clear();
  setMode(s, 'play');
  ui.lsSet('gg-blitz-seen', '1');
}
function pause(s) { if (s.mode === 'play' && s.run && (s.run.phase === 'run' || s.run.phase === 'intro')) { s.held = false; keepLive(s); setMode(s, 'paused'); } }
// how far today's run has got, kept as it goes (one left behind counts where it got to)
function keepLive(s) { if (s.run && !s.run.test && !s.run.banked) B.keepLive(s.run, runKey(s)); }
// The profile a run is banked to: the one it started on, even if another tab has since switched who this phone is (its
// record is still there), else the one on now (a guest renamed mid-run: their record moved to the new name)
function runKey(s) {
  const k = s.run && s.run.key, now = B.profileKey();
  if (!k || k === now) return now;
  try { return localStorage.getItem(B.storageKey(k)) != null ? k : now; } catch (_) { return now; }
}
function finish(s) {
  s.resultKey = runKey(s);
  // (Test play's run: nothing banked or posted)
  s.result = s.run.test ? {rec: B.load(s.resultKey), newBest: false, dayBest: false, saved: true, goals: null, test: true} : B.bank(s.run, s.resultKey, new Date(), CH.settle);
  clearToasts(s); hint(s, false);
  clearTimeout(s.bannerT); const bn = s.el.querySelector('[data-bb-banner]'); if (bn) bn.classList.remove('is-on'); // (the card has the floor)
  if (!s.run.test) BB.autoPost().then(posted => { if (posted) boardChanged(s); });
  const g = s.result.goals, ups = (g && g.ups) || [], sum = g ? g.done.reduce((a, d) => a + d.xp, 0) : 0;
  const said = `${nf(B.yards(s.run))} yards, ${nf(s.run.coins)} coins${s.result.newBest ? ', a new best' : ''}.`
    + (g && g.done.length ? ` ${g.done.length === 1 ? '1 challenge' : `${g.done.length} challenges`} done, ${nf(sum)} XP.` : '');
  if (ups.length) {
    // a level up: its card first, then the run's
    const top = ups[ups.length - 1], all = ups.reduce((a, u) => ({coins: a.coins + u.coins, head: a.head + u.head, wind: a.wind + u.wind, item: u.item || a.item}), {coins: 0, head: 0, wind: 0, item: null});
    s.snd.play('level');
    setMode(s, 'level');
    if (s.touch) ui.haptic('celebrate');
    const b = s.el.querySelector('.bb-up-b');
    if (b && !ui.RM) ui.confetti(b.getBoundingClientRect(), {colors: ['#6BE08F', '#FFD23F', '#FFFFFF'], count: 70});
    ui.announce(`Level up! Level ${top.l}, ${top.title}. ${rewardWords(all)}. ${said}`);
    return;
  }
  s.snd.play('over', {best: s.result.newBest});
  setMode(s, 'over');
  ui.announce(said);
}
function hud(s, force) {
  const run = s.run, yd = run ? B.yards(run) : 0, coins = run ? run.coins : 0;
  if (!force && yd === s.hudYd && coins === s.hudCoins) return;
  s.hudYd = yd; s.hudCoins = coins;
  const route=PRESENT.route(run), loc=s.el.querySelector('[data-bb-route]');
  if(loc){loc.querySelector('b').textContent=route.name;loc.querySelector('small').textContent=`SECTOR ${String(route.n).padStart(2,'0')}`;loc.querySelector('i').style.transform=`scaleX(${route.progress})`;}
  s.el.querySelector('[data-bb-yd]').textContent = nf(yd);
  s.el.querySelector('[data-bb-coins]').textContent = nf(coins);
  if (force) s.el.querySelector('[data-bb-best]').textContent = `BEST ${nf(B.load().best)}`;
  const w = s.el.querySelector('[data-bb-wind]'), ready = !!(run && run.wind > 0 && s.mode === 'play');
  if (w && w.hidden === ready) w.hidden = !ready;
}

function setTab(s, tab, focus) {
  if (s.mode !== 'board' || (tab !== 'today' && tab !== 'season')) return;
  s.boardTab = tab;
  s.el.querySelectorAll('[data-bb-tab]').forEach(b => { const on = b.dataset.bbTab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
  const rows = s.el.querySelector('[data-bb-rows]');
  if (rows) { rows.setAttribute('aria-labelledby', 'bb-tab-' + tab); rows.innerHTML = boardBody(tab); rows.scrollTop = 0; }
}
function soundButton(s) {
  const b = s.el.querySelector('[data-bb-sound]'), on = s.snd.on();
  if (!b) return;
  b.setAttribute('aria-pressed', String(on)); b.innerHTML = SPEAKER(on);
  ui.announce(on ? 'Sound on' : 'Sound off');
}

// ============================================================================ The frame
function frame(s, now) {
  if (s.dead) return;
  s.raf = requestAnimationFrame(t => frame(s, t));
  const dt = Math.min(0.05, Math.max(0, (now - (s.last || now)) / 1000));
  s.last = now; s.clock += dt;
  if (s.mode === 'play' && s.run) {
    // two half steps a frame keep fast collisions honest
    for (let i = 0; i < 2; i++) B.step(s.run, dt / 2, s.held || s.keys.size > 0);
    s.stride = (s.stride || 0) + dt * (s.run.speed || 0) * 0.075;
    exhaust(s, dt);
    embers(s, dt);
    sounds(s);
    takeEvents(s);
    if (s.hintOn && s.run.t > (s.hintUntil || 3.2)) hint(s, false);
    goalsTick(s);
    hud(s, false);
    if (s.run.t - (s.keptT || 0) >= 1) { s.keptT = s.run.t; keepLive(s); }
  } else if (s.mode === 'over' && s.run) {
    // the scene keeps settling behind the card
  }
  if (s.mode !== 'paused') stepFx(s, dt);
  s.shake = Math.max(0, s.shake - dt * 30);
  s.flash = Math.max(0, s.flash - dt * 2.4);
  draw(s);
}
function draw(s) {
  const ctx = s.g, run = s.run, t = s.clock;
  const cam = run && run.phase !== 'intro' ? run.x : 0;
  const sx = s.shake ? (Math.random() - 0.5) * s.shake : 0, sy = s.shake ? (Math.random() - 0.5) * s.shake : 0;
  const k = s.dpr * s.sc;
  ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
  ctx.setTransform(k, 0, 0, k, s.dpr * sx, s.dpr * (s.oy + sy));
  const v = {cam, vw: s.vw, top: -s.oy / s.sc - 10, bot: (s.Hc - s.oy) / s.sc + 10, t};
  ctx.save(); ctx.translate(-cam, 0);
  // the scenery: Evan's panoramas, each place anchored to the world, the next blending in (views/blitz-scenes.js)
  SC.draw(ctx, v);
  PRESENT.atmosphere(ctx, v, !ui.RM);
  // a Head Start: speed lines streaming past
  if (run && run.boostTo) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const y = B.CEIL + A.hash(i, 3) * (B.FLOOR - B.CEIL), L = 40 + A.hash(i, 5) * 70, span = s.vw + 200;
      const x = cam + s.vw + 100 - ((t * 1400 + A.hash(i, 7) * span) % span);
      ctx.lineWidth = 1 + A.hash(i, 9) * 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L, y); ctx.stroke();
    }
    ctx.restore();
  }
  if (run && !s.wallGone) A.drawWall(ctx, run.wallX, t);
  else if (!run) A.drawWall(ctx, B.playerX(s.vw) + 22, t);
  // pickups and hazards
  if (run) {
    for (const e of run.ents) {
      if (e.k === 'coin') { if (e.x > cam - 10 && e.x < cam + s.vw + 10) A.drawCoin(ctx, e.x, e.y, t); }
      else if (e.k === 'tok') A.drawCrate(ctx, e.x, e.y + Math.sin(run.t * 3 + e.b) * 6, t);
      else if (e.k === 'zap') { const [ax, ay, bx, by] = B.zapEnds(e, run.t - e.t0); A.drawZap(ctx, ax, ay, bx, by, t, e.x | 0); }
    }
  }
  // the runner
  PRESENT.runnerLight(ctx, run, v, t, !ui.RM);
  ctx.save(); ctx.shadowColor='rgba(8,18,30,.75)'; ctx.shadowBlur=3; ctx.shadowOffsetY=2;
  drawPlayer(s, ctx, t); ctx.restore();
  if (run) {
    for (const e of run.ents) {
      const age = run.t - e.t0;
      if (e.k === 'laser' && age > 0) {
        const on = age > e.warn && age < e.warn + e.on;
        A.drawLaser(ctx, cam, cam + s.vw, e.y, t, Math.min(1, age / e.warn), on, on ? Math.min(1, (e.warn + e.on - age) / 0.15) : 1);
      } else if (e.k === 'ball' && age >= 0) {
        if (e.state === 'warn') A.drawWarn(ctx, cam + s.vw - 20, e.y, t, Math.min(1, age / e.warn), age >= e.warn);
        else if (e.state === 'fly') at(ctx, e.fx, e.y, () => A.drawFireball(ctx, t));
      }
    }
  }
  drawFx(ctx, s);
  // (the checks' view of what can be hit: window.__bbHit)
  if (run && window.__bbHit) { ctx.strokeStyle = '#00FF88'; ctx.lineWidth = 1; for (const c of B.playerBody(run)) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.stroke(); } }
  ctx.restore();
  if (s.flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,255,255,${Math.min(0.75, s.flash * 0.8)})`; ctx.fillRect(0, 0, s.cv.width, s.cv.height); }
}
// He (and his ride, and a flaming football) is drawn SIZE times the art's units, about his feet (the ball about its middle).
function at(ctx, x, y, fn) { ctx.save(); ctx.translate(x, y); ctx.scale(B.SIZE, B.SIZE); fn(); ctx.restore(); }
// Evan's sprites when they've loaded (views/blitz-sprites.js); the drawn rig and rides until then. RUN_H: how tall the
// runner's sprite stands (world units).
const RUN_H = 36 * B.SIZE; // (58 units: about a sixth of the band)
const FALLBACK_RIDE = {eagle: 'drawBlimp', buggy: 'drawCart', truck: 'drawSled'};
const FALLBACK_POSE = {eagle: 'blimp', buggy: 'cart', truck: 'sled'};
// each ride's size: its reference animation's width in world units (core/blitz.js VEH's hit circles fit these)
// (the second set's rides, Dec 3 2026, are drawn about as tall as wide with their rider: the ATV 86 wide, the car 94,
// the Warhawk and the Jet Bike 80, so they stand over their hit circles without dwarfing him on foot)
const RIDE_FIT = {eagle: ['ride', 80], buggy: ['drive', 86], truck: ['drive', 94], jetbike: ['ride', 80]};
const rideScale = (kind, a) => SP.fitScale(kind, a, RIDE_FIT[kind][0], RIDE_FIT[kind][1]);
// a ride's frame for this moment: [animation, frame]
function rideFrame(kind, p, t) {
  if (kind === 'eagle' || kind === 'jetbike') {
    if (p.thrust) return ['boost', SP.frameAt(kind, 'boost', t, {fps: 14, loop: true})];
    if (p.ground) { const n = SP.anim(kind, 'land').length; return ['land', n - 1]; }
    return ['ride', SP.frameAt(kind, 'ride', t, {fps: 12, loop: true})];
  }
  if (!p.ground) { const n = SP.anim(kind, 'air').length || 1; const i = Math.max(0, Math.min(n - 1, Math.floor((p.vy + 700) / 1400 * n))); return ['air', i]; }
  if (p.land > 0) { const n = SP.anim(kind, 'touchdown').length; return ['touchdown', Math.min(n - 1, Math.floor((1 - p.land / 0.24) * n))]; }
  // the truck runs 30% faster: its boost loop, flames on (its first frame is the plain truck, left out)
  if (kind === 'truck' && SP.anim('truck', 'boost').length > 1) { const n = SP.anim('truck', 'boost').length - 1; return ['boost', 1 + Math.floor(t * 14) % n]; }
  return ['drive', SP.frameAt(kind, 'drive', t, {fps: 14, loop: true})];
}
function drawPlayer(s, ctx, t) {
  const run = s.run, H = heroOf(s), sp = SP.ready(H), kR = sp ? SP.scaleOf(H, RUN_H) : 0;
  const pack = SP.anim(H, 'runpack').length ? 'runpack' : 'run', idle = SP.anim(H, 'idle').length ? 'idle' : 'stance';
  if (!run) {
    if (sp) SP.draw(ctx, H, idle, SP.frameAt(H, idle, t, {fps: 5, loop: true}), B.STANCE_X, B.FLOOR, kR);
    else at(ctx, B.STANCE_X, B.FLOOR, () => A.drawRunner(ctx, A.poseOf('stance', t), 0, 0, t));
    return;
  }
  const p = run.p, x = run.phase === 'intro' ? p.ix : run.x + B.playerX(run.vw);
  const alpha = p.inv > 0 && !run.boostTo && run.phase === 'run' && Math.floor(t * 16) % 2 ? 0.45 : 1; // (no blinking while a Head Start carries him)
  s.alpha = alpha;
  const stride = s.stride || 0, nRun = SP.anim(H, pack).length || 8;
  if (run.phase === 'intro') {
    const u = run.pt / 0.62;
    if (sp) SP.draw(ctx, H, pack, SP.frameAt(H, pack, run.pt, {fps: 18, loop: true}), x, B.FLOOR, kR);
    else at(ctx, x, B.FLOOR, () => A.drawRunner(ctx, A.poseOf(u > 0.55 ? 'charge' : 'run', t, run.pt * 22), 0, 0, t));
    return;
  }
  if (run.phase === 'down' || run.phase === 'over') {
    const rot = p.ang;
    if (sp && SP.anim(H, 'hit').length) {
      // the second set's hit: knocked back and down (its frames, then held on the one where he lies); his bounce is the core's
      const n = SP.anim(H, 'hit').length, d = Math.min(n - 1, SP.meta(H, 'down') ?? n - 1);
      const i = run.phase === 'over' ? d : Math.min(d, Math.floor(run.pt * 10));
      s.pose = 'hit'; s.poseI = i;
      SP.draw(ctx, H, 'hit', i, x, p.y, kR);
    } else if (sp) {
      SP.draw(ctx, H, 'stance', 0, x, p.y, kR, {rot, pivot: RUN_H * 0.35});
    } else {
      at(ctx, x, p.y, () => A.drawRunner(ctx, A.poseOf('tumble', t), 0, 0, t, {rot}));
    }
    return;
  }
  const v = run.veh;
  if (v) {
    // (the eagle's flight on the Warhawk, or on the Jet Bike every other ride he takes: the core's rides stay three)
    const sheet = rideSheetOf(run);
    s.rideSheet = sheet;
    if (SP.ready(sheet) && sp) {
      const [a, i] = rideFrame(sheet, p, t);
      SP.draw(ctx, sheet, a, i, x, p.y, rideScale(sheet, a), {alpha});
    } else {
      at(ctx, x, p.y, () => A[FALLBACK_RIDE[v.kind]](ctx, 0, 0, t, A.poseOf(FALLBACK_POSE[v.kind], t), p.thrust || run.x));
    }
    return;
  }
  if (sp) {
    // his moves: the run, the takeoff, then in the air the sheet's flight with the jets firing while held (Evan's second
    // set flies him headfirst, holding on: Dec 3 2026) and the same without the flame when let go (glide); the landing
    // (its last frames), and back to the run. An older atlas (hover, no fly loop of the second set's kind) as before.
    let a, i, bob = 0, sway = 0;
    const set2 = SP.anim(H, 'glide').length > 0 && SP.anim(H, 'fly').length > 0 && !!SP.anim(H, 'glide')[0].nz;
    const air = set2 || SP.anim(H, 'hover').length > 0;
    // a flame of the shop's (not Classic), or a Head Start's big one, is drawn: he flies on glide (no painted flame) with
    // it coming out of the nozzle behind him; Classic keeps the sheet's own
    const drawn = air && (s.flame && s.flame.id !== 'classic' || !!run.boostTo);
    if (p.ground) {
      if (p.land > 0) { a = SP.anim(H, 'landpack').length ? 'landpack' : 'land'; const n = SP.anim(H, a).length; i = Math.min(n - 1, n - 3 + Math.floor((1 - p.land / 0.24) * 3)); } // (landpack: the last frame keeps the jetpack on)
      else { a = pack; i = SP.frameAt(H, pack, stride / (Math.PI * 2) * nRun, {fps: 1, loop: true}); } // (one stride a loop)
    } else if (p.thrust && p.air < 0.24 && !drawn) { a = 'takeoff'; const n = SP.anim(H, 'takeoff').length; i = Math.min(n - 1, 2 + Math.floor(p.air / 0.24 * (n - 2))); }
    else if (set2) {
      a = p.thrust && !drawn ? 'fly' : 'glide';
      i = SP.frameAt(H, a, t, {fps: a === 'fly' ? 14 : 8, loop: true});
      if (drawn) i = 0; // (the drawn flame comes out of one nozzle, steady)
      if (!ui.RM) { bob = Math.sin(t * 6.5) * 1.1; sway = Math.sin(t * 4.3) * 0.03; }
    } else if (air) {
      // held in the air by the pack: a gentle bob and sway as it carries him (none under reduced motion)
      a = p.thrust && !drawn ? 'hover' : 'glide'; i = 0;
      if (!ui.RM) { bob = Math.sin(t * 6.5) * 1.1; sway = Math.sin(t * 4.3) * 0.03; }
    } else if (p.thrust) { a = 'fly'; i = SP.frameAt(H, 'fly', t, {fps: 14, loop: true}); } // (an older atlas)
    else { a = 'land'; i = Math.min(2, Math.floor(t * 8) % 3); }
    const rot = p.ground ? 0 : Math.max(-0.18, Math.min(0.18, p.vy / 2400)) + sway;
    s.pose = a; s.poseI = i; s.rot = rot; // (for the exhaust, and the checks)
    if (drawn && a === 'glide' && p.thrust) {
      const [nx, ny] = nozzleAt(s, x, p.y + bob), boost = !!run.boostTo;
      s.flameDrawn = true;
      A.drawJetFlame(ctx, nx, ny, (s.nzAng ?? NOZZLE_ANG) + rot, (boost ? 34 : 17) * (0.92 + 0.08 * Math.sin(t * 29)), t, s.flame && s.flame.id !== 'classic' ? s.flame : SHOP.flameOf('classic'));
    } else s.flameDrawn = false;
    SP.draw(ctx, H, a, i, x, p.y + bob, kR, {alpha, rot, pivot: RUN_H * 0.5});
    return;
  }
  let pose;
  if (p.ground) pose = p.land > 0 ? A.poseOf('land', t, p.land / 0.24) : A.poseOf('run', t, stride);
  else pose = p.thrust ? A.poseOf('fly', t) : A.poseOf('fall', t);
  at(ctx, x, p.y, () => A.drawRunner(ctx, pose, 0, 0, t, {alpha, rot: p.ground ? 0 : Math.max(-0.25, Math.min(0.25, p.vy / 1800))}));
}

// ============================================================================ Input
// (a selection already made, say by a long press before this view took the touches, goes)
function clearSelection() {
  try { const sel = window.getSelection && window.getSelection(); if (sel && sel.rangeCount && !sel.isCollapsed) sel.removeAllRanges(); } catch (_) {}
}

function bind(s) {
  const st = s.root.querySelector('[data-bb-stage]');
  const down = e => {
    if (s.mode !== 'play') return;
    if (e.target.closest('button')) return;
    e.preventDefault();
    clearSelection();
    s.ptrs.add(e.pointerId); s.held = true;
    try { st.setPointerCapture(e.pointerId); } catch (_) {}
  };
  // A finger held on the game is a hold to fly, never a long press (Dec 1 2026, Evan: "The screen keeps trying to select
  // something to copy and paste when im playing"): iOS starts selecting text (the loupe, Copy | Paste) under a finger held
  // still, whatever the CSS says, unless the touch itself is cancelled. The stage's touches are the game's alone (the
  // pointer events that fly him still come); a card's buttons are outside the stage, so their taps still click.
  s.onTouch = e => { if (e.cancelable && !(e.target.closest && e.target.closest('button'))) e.preventDefault(); };
  st.addEventListener('touchstart', s.onTouch, {passive: false});
  st.addEventListener('touchmove', s.onTouch, {passive: false});
  // and no selection starts anywhere while the game is on screen (a text field, were one ever shown over it, keeps its own)
  s.onSel = e => {
    if (!s.ctx.visible) return;
    const el = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
    if (!(el && el.closest && el.closest('input, textarea, [contenteditable="true"]'))) e.preventDefault();
  };
  document.addEventListener('selectstart', s.onSel);
  // (every finger counts: lifting a second one never cuts the jets while the first stays down)
  const up = e => { s.ptrs.delete(e.pointerId); s.held = s.ptrs.size > 0; };
  st.addEventListener('pointerdown', s.onDown = down);
  st.addEventListener('pointerup', s.onUp = up);
  st.addEventListener('pointercancel', up);
  st.addEventListener('lostpointercapture', up);
  st.addEventListener('contextmenu', s.onCtx = e => e.preventDefault());
  const HOLD = ['Space', 'ArrowUp', 'KeyW'];
  s.onKey = e => {
    if (!s.ctx.visible) return;
    if (e.type === 'keydown' && e.code === 'Escape' && s.mode === 'play') { pause(s); e.preventDefault(); return; }
    if (e.type === 'keydown' && e.code === 'Escape' && s.mode === 'board') { closeBoard(s); e.preventDefault(); return; }
    if (e.type === 'keydown' && e.code === 'Escape' && s.mode === 'shop') { closeShop(s); e.preventDefault(); return; }
    if (e.type === 'keydown' && e.code === 'Escape' && s.mode === 'goals') { closeGoals(s); e.preventDefault(); return; }
    if (e.type === 'keydown' && e.code === 'Escape' && s.mode === 'level') { setMode(s, 'over'); e.preventDefault(); return; }
    // the Challenges card's two tabs: the arrows move between them
    if (e.type === 'keydown' && s.mode === 'goals' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && e.target.closest && e.target.closest('[data-bb-gtab]')) {
      setGoalTab(s, s.goalTab === 'levels' ? 'goals' : 'levels', true); e.preventDefault(); return;
    }
    // the shop's three tabs: the arrows move between them
    if (e.type === 'keydown' && s.mode === 'shop' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && e.target.closest && e.target.closest('[data-bb-stab]')) {
      const i = SHOP_TABS.findIndex(([k]) => k === (s.shopTab || 'gear')), n = SHOP_TABS.length;
      setShopTab(s, SHOP_TABS[(i + (e.code === 'ArrowRight' ? 1 : n - 1)) % n][0], true); e.preventDefault(); return;
    }
    // the leaderboard's two tabs: the arrows move between them
    if (e.type === 'keydown' && s.mode === 'board' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && e.target.closest && e.target.closest('[data-bb-tab]')) {
      setTab(s, s.boardTab === 'season' ? 'today' : 'season', true); e.preventDefault(); return;
    }
    if (!HOLD.includes(e.code)) return;
    if (s.mode !== 'play') {
      // off play, a key held from the run, and any auto-repeat, is swallowed: it never presses Resume or Run it back
      if (e.type === 'keyup') { if (s.swallow.delete(e.code)) e.preventDefault(); }
      // (but the leaderboard's list scrolls with a held ↑ or Space: only a key still down from the run is swallowed there)
      else if (s.swallow.has(e.code) || (e.repeat && !((s.mode === 'board' || s.mode === 'shop' || s.mode === 'goals') && e.target.closest && e.target.closest('[data-bb-rows], [data-bb-shoprows], [data-bb-goalrows]')))) e.preventDefault();
      return;
    }
    if (e.target && e.target.closest && e.target.closest('button') && e.code === 'Space') e.target.blur();
    e.preventDefault();
    if (e.type === 'keydown') s.keys.add(e.code); else { s.keys.delete(e.code); s.swallow.delete(e.code); }
  };
  window.addEventListener('keydown', s.onKey);
  window.addEventListener('keyup', s.onKey);
  s.onBlur = () => { s.held = false; s.keys.clear(); s.ptrs.clear(); pause(s); };
  window.addEventListener('blur', s.onBlur);
  // (hidden, the sound stops whatever's on screen, the card or the title too; back, it wakes unless the run is paused)
  s.onVis = () => { if (document.hidden) { s.onBlur(); s.snd.suspend(); } else if (s.ctx.visible && s.mode !== 'paused') s.snd.resume(); };
  document.addEventListener('visibilitychange', s.onVis);
  s.root.addEventListener('pointerdown', s.onAny = e => { s.touch = e.pointerType === 'touch'; }, true);
  s.root.addEventListener('click', s.onClick = e => {
    if (e.target.closest('[data-bb-sound]')) { s.snd.set(!s.snd.on()); soundButton(s); return; }
    if (e.target.closest('[data-bb-play]')) { buzz(s, 'light'); s.snd.unlock(); start(s); return; }
    if (e.target.closest('[data-bb-share]')) { shareScore(s); return; }
    if (e.target.closest('[data-bb-board]')) { openBoard(s); return; }
    if (e.target.closest('[data-bb-shop]')) { openShop(s); return; }
    if (e.target.closest('[data-bb-shop-done]')) { closeShop(s); return; }
    if (e.target.closest('[data-bb-goals-done]')) { closeGoals(s); return; }
    if (e.target.closest('[data-bb-goals]')) { openGoals(s); return; }
    const gtab = e.target.closest('[data-bb-gtab]');
    if (gtab) { setGoalTab(s, gtab.dataset.bbGtab, false); return; }
    const sw = e.target.closest('[data-bb-swap]');
    if (sw) { doSwap(s, sw); return; }
    if (e.target.closest('[data-bb-lvdone]')) { setMode(s, 'over'); return; }
    const lw = e.target.closest('[data-bb-lvwear]');
    if (lw) {
      const what = lw.dataset.bbLvwear, res = SHOP.equip(what, s.resultKey || B.profileKey());
      if (!res.ok) { ui.toast('This phone couldn’t save that.'); return; }
      looks(s);
      const li = lw.closest('li');
      lw.outerHTML = `<span class="bb-tag is-on">${ui.icon('check')}<span>On</span></span>`;
      if (li) { li.tabIndex = -1; li.focus({preventScroll: true}); } // (focus stays in the card)
      ui.announce(`${nameOf(what)} on.`);
      return;
    }
    const stab = e.target.closest('[data-bb-stab]');
    if (stab) { setShopTab(s, stab.dataset.bbStab, false); return; }
    const buy = e.target.closest('[data-bb-buy]');
    if (buy) { doBuy(s, buy.dataset.bbBuy); return; }
    const eq = e.target.closest('[data-bb-equip]');
    if (eq) { doEquip(s, eq.dataset.bbEquip); return; }
    const hs = e.target.closest('[data-bb-hs]');
    if (hs) {
      const on = !B.load().shop.useHead;
      if (SHOP.setUseHead(on)) { hs.outerHTML = headChipHTML(B.load()); const nb = s.el.querySelector('[data-bb-hs]'); if (nb) nb.focus({preventScroll: true}); ui.announce(`Head Start ${on ? 'on' : 'off'} for the next run`); }
      return;
    }
    if (e.target.closest('[data-bb-board-done]')) { closeBoard(s); return; }
    const tab = e.target.closest('[data-bb-tab]');
    if (tab) { setTab(s, tab.dataset.bbTab, false); return; }
    if (e.target.closest('[data-bb-pause]')) { pause(s); return; }
    if (e.target.closest('[data-bb-resume]')) { s.last = 0; s.snd.unlock(); setMode(s, 'play'); return; }
    if (e.target.closest('[data-bb-quit]')) { s.run.phase = 'over'; finish(s); }
  });
}

export default {
  id: 'blitz',
  chrome: 'none',
  title: 'Blitz Breakout',

  render() {
    return `<div class="bb" data-bb data-mode="title">`
      + `<div class="bb-stage" data-bb-stage><canvas class="bb-cv" aria-label="Blitz Breakout" role="img"></canvas></div>`
      + `<div class="bb-hud">`
      + `<button type="button" class="bb-icon" data-bb-back data-back aria-label="Back">${ui.icon('chevron-left')}</button>`
      + `<div class="bb-score" aria-live="off"><b data-bb-yd>0</b><small>YDS</small><span class="bb-best" data-bb-best></span></div>`
      + `<div class="bb-coins"><span class="bb-windb" data-bb-wind hidden role="img" aria-label="Second Wind ready">${GEAR_ICON.wind}</span><i class="bb-coin" aria-hidden="true"></i><b data-bb-coins>0</b></div>`
      + `<button type="button" class="bb-icon" data-bb-sound aria-label="Sound" aria-pressed="${SFX.soundOn()}">${SPEAKER(SFX.soundOn())}</button>`
      + `<button type="button" class="bb-icon" data-bb-pause hidden aria-label="Pause">${ui.icon('pause-fill')}</button>`
      + `</div>`
      + `<div class="bb-route" data-bb-route aria-hidden="true"><small>SECTOR 01</small><b>Locker Room</b><span><i></i></span></div>`
      + `<div class="bb-banner" data-bb-banner aria-hidden="true"></div>`
      + `<div class="bb-hint" data-bb-hint aria-hidden="true"><span>HOLD TO FLY</span></div>`
      + `<div class="bb-done" data-bb-done role="status" aria-live="polite"></div>`
      + `<div class="bb-cardw" data-bb-card hidden></div>`
      + `</div>`;
  },

  mount(el, ctx) {
    const root = el.querySelector('[data-bb]');
    const s = {ctx, el: root, root, cv: root.querySelector('canvas'), run: null, fx: [], mode: 'title', held: false, keys: new Set(), ptrs: new Set(), swallow: new Set(),
      shake: 0, flash: 0, clock: 0, last: 0, zoneShown: 0, dead: false, boardTab: 'today', snd: SFX.create(), toastQ: [], goalsShown: new Set()};
    s.g = s.cv.getContext('2d');
    ST.set(ctx, s);
    document.documentElement.classList.add('is-blitz');
    SC.loadAll(); // (the locker room first, for the title; the rest after it, in the order they come)
    looks(s); // (his uniform and flame, this profile's: the shop's)
    SP.loadAll().then(() => { if (!s.dead) looks(s); }); // (Evan's sprites: the runner and the rides; recoloured once loaded)
    // the leaderboard: the board starts once the day's puzzles have loaded (core/daily.js), and comes in by itself
    daily.ensure().catch(() => {});
    s.unsubBoard = daily.subscribe(type => { if (type === 'lb' || type === 'ready' || type === 'error') boardChanged(s); });
    size(s);
    s.ro = new ResizeObserver(() => size(s));
    s.ro.observe(root);
    bind(s);
    B.settleLive(); // (a run left behind when the page went: it counts where it got to)
    setMode(s, 'title');
    // the countdown to the next run, and the title when the day turns (or today's run comes in from another phone)
    s.cdT = setInterval(() => boardChanged(s), 15000);
    s.raf = requestAnimationFrame(t => frame(s, t));
  },

  // (app.js refreshes a visible screen on 'data' and 'me'; without this it would rebuild the view and throw the run away)
  update(ctx) {
    const s = ST.get(ctx);
    if (!s || s.dead) return;
    looks(s); // (another profile wears its own)
    if (s.mode !== 'play' && s.mode !== 'paused') B.settleLive();
    if (s.mode === 'title') setMode(s, 'title'); // (the title card's best, coins and runs are the profile's)
    else if (s.mode === 'shop') { const rows = s.el.querySelector('[data-bb-shoprows]'); if (rows) rows.innerHTML = shopBody(s.shopTab || 'gear', B.load()); shopChanged(s, ''); }
    else if (s.mode === 'goals') setMode(s, 'goals');
    else { hud(s, true); boardChanged(s); }
    BB.autoPost();
  },

  onShow(ctx) {
    const s = ST.get(ctx);
    document.documentElement.classList.add('is-blitz');
    if (s && !s.raf && !s.dead) { s.last = 0; s.raf = requestAnimationFrame(t => frame(s, t)); }
    if (s && !s.dead && s.mode !== 'paused') s.snd.resume();
  },

  onHide(ctx) {
    const s = ST.get(ctx);
    document.documentElement.classList.remove('is-blitz');
    if (!s) return;
    pause(s);
    s.snd.suspend();
    cancelAnimationFrame(s.raf); s.raf = 0;
  },

  unmount(el, ctx) {
    const s = ST.get(ctx);
    document.documentElement.classList.remove('is-blitz');
    if (!s) return;
    // (leaving mid-run ends the run there: today's, banked where it got to)
    if (s.run && !s.run.test && !s.run.banked && (s.mode === 'play' || s.mode === 'paused')) { try { B.bank(s.run, runKey(s), new Date(), CH.settle); BB.autoPost(); } catch (e) { console.error(e); } }
    s.dead = true;
    cancelAnimationFrame(s.raf); clearInterval(s.cdT);
    clearTimeout(s.bannerT); clearTimeout(s.warmT); clearTimeout(s.toastT); clearTimeout(s.swapT); clearTimeout(s.turnT);
    s.snd.close();
    s.unsubBoard && s.unsubBoard();
    s.ro && s.ro.disconnect();
    window.removeEventListener('keydown', s.onKey); window.removeEventListener('keyup', s.onKey);
    window.removeEventListener('blur', s.onBlur);
    document.removeEventListener('visibilitychange', s.onVis);
    document.removeEventListener('selectstart', s.onSel);
    ST.delete(ctx);
  }
};

export const __dev = {states: ST, many: false};
const DEV = __dev;
