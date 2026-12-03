// Blitz Breakout's shop (Dec 1 2026, Evan: "Add a shop"): what the coins he banks buy. Each profile's coins and what
// it bought stay on this phone, in its own record (core/blitz.js load/save: the `shop` field); nothing is posted.
//   Gear: the Coin Magnet (three levels: coins within its reach fly to him; coins only, never yards), Head Starts (a run
//   that rockets him 300 yards out of the tunnel, untouchable) and Second Winds (saved once from a hit on foot),
//   one of each used a run.
//   Uniforms: his red #7 in another colour (his rides' red too); views/blitz-sprites.js recolours the sheets. The 32
//   NFL teams' (Dec 3 2026) are uniforms too, each in its team's colour.
//   Jet flames: the jetpack's fire in another colour (views/blitz-art.js drawJetFlame, the exhaust's sparks).
//   Players (Dec 3 2026, Evan's sprite sheets): who runs, flies and rides; each his own sheet (views/blitz-sprites.js,
//   tools/blitz/sprites/sheets_v3.py), the red #7 free. A uniform recolours whoever is on (his red).
// A purchase or a change only counts once it's saved: storage that refuses it changes nothing, coins included.
//   Some looks aren't sold: levels unlock them (core/blitz-challenges.js rewardsOf; lv: the level), owned once the
//   profile's challenges have reached it (derived, never stored).
// Exports: SUITS, FLAMES, HEROES, heroOf(id), MAGNET, ITEMS, suitOf(id), flameOf(id), owns(rec, what), lockOf(what), priceOf(rec, what),
// buy(what, profile), equip(what, profile), useItem(kind, profile), setUseHead(on, profile), runOptions(rec).
import * as B from './blitz.js';

// h: the hue his red becomes; s, l: how its saturation and lightness scale (Blackout drains it, Gold Rush brightens it);
// sw: the swatch the shop shows
const TEAM_PRICE = 600;
export const SUITS = [
  {id: 'home', name: 'Home Red', price: 0, sw: '#C2202C'},
  {id: 'royal', name: 'Royal Blue', price: 250, h: 222, s: 0.9, l: 1.05, sw: '#2457D6'},
  {id: 'forest', name: 'Forest Green', price: 250, h: 142, s: 0.75, l: 0.85, sw: '#1E8A4C'},
  {id: 'blaze', name: 'Blaze Orange', price: 400, h: 24, s: 1.0, l: 1.12, sw: '#F07A1A'},
  {id: 'purple', name: 'Purple Reign', price: 500, h: 272, s: 0.72, l: 0.92, sw: '#6B3FB5'},
  {id: 'teal', name: 'Teal Wave', price: 700, h: 182, s: 0.85, l: 0.9, sw: '#11928F'},
  {id: 'black', name: 'Blackout', price: 900, h: 220, s: 0.08, l: 0.42, sw: '#26282E'},
  {id: 'gold', name: 'Gold Rush', price: 1500, h: 45, s: 0.95, l: 1.3, sw: '#E3B21C'},
  // levels only
  {id: 'silver', name: 'Silver Streak', price: 0, lv: 5, h: 214, s: 0.1, l: 1.5, sw: '#BAC4D0'},
  {id: 'glacier', name: 'Glacier', price: 0, lv: 15, h: 193, s: 0.55, l: 1.45, sw: '#86D3EE'},
  // NFL teams (Dec 3 2026, Evan's sheet of 32 team skins): his jersey and helmet in the team's colour (c: shaded as his own
  // colour was, views/blitz-sprites.js); i: the team's picture in img/blitz/sprites/teams-icon-v1.webp (the sheet's order)
  ...[['ari', 'Arizona Cardinals', '#97233F'], ['atl', 'Atlanta Falcons', '#1A1F26'], ['bal', 'Baltimore Ravens', '#241773'],
    ['buf', 'Buffalo Bills', '#00338D'], ['car', 'Carolina Panthers', '#1A1F26'], ['chi', 'Chicago Bears', '#0B162A'],
    ['cin', 'Cincinnati Bengals', '#FB4F14'], ['cle', 'Cleveland Browns', '#4A2C0A'], ['dal', 'Dallas Cowboys', '#003594'],
    ['den', 'Denver Broncos', '#FB4F14'], ['det', 'Detroit Lions', '#0076B6'], ['gb', 'Green Bay Packers', '#203731'],
    ['hou', 'Houston Texans', '#03202F'], ['ind', 'Indianapolis Colts', '#002C5F'], ['jax', 'Jacksonville Jaguars', '#006778'],
    ['kc', 'Kansas City Chiefs', '#E31837'], ['lv', 'Las Vegas Raiders', '#16181B'], ['lac', 'Los Angeles Chargers', '#0080C6'],
    ['la', 'Los Angeles Rams', '#003594'], ['mia', 'Miami Dolphins', '#008E97'], ['min', 'Minnesota Vikings', '#4F2683'],
    ['ne', 'New England Patriots', '#002244'], ['no', 'New Orleans Saints', '#1A1F26'], ['nyg', 'New York Giants', '#0B2265'],
    ['nyj', 'New York Jets', '#125740'], ['phi', 'Philadelphia Eagles', '#004C54'], ['pit', 'Pittsburgh Steelers', '#1A1F26'],
    ['sf', 'San Francisco 49ers', '#AA0000'], ['sea', 'Seattle Seahawks', '#002244'], ['tb', 'Tampa Bay Buccaneers', '#D50A0A'],
    ['ten', 'Tennessee Titans', '#0C2340'], ['was', 'Washington Commanders', '#5A1414']]
    .map(([t, name, c], i) => ({id: 'nfl' + t, name, price: TEAM_PRICE, team: true, c, i, sw: c}))
];
// c: the flame's core, middle and edge ('r,g,b'); rainbow: the hue turns as it burns
export const FLAMES = [
  {id: 'classic', name: 'Classic', price: 0, c: ['255,246,200', '255,150,36', '255,70,24']},
  {id: 'blue', name: 'Blue Blaze', price: 300, c: ['232,250,255', '96,186,255', '40,92,232']},
  {id: 'toxic', name: 'Toxic Green', price: 300, c: ['242,255,214', '144,240,72', '36,168,44']},
  {id: 'plasma', name: 'Purple Plasma', price: 600, c: ['252,232,255', '204,112,255', '122,40,224']},
  {id: 'gold', name: 'Golden Sparks', price: 1000, c: ['255,255,232', '255,216,84', '222,150,20']},
  {id: 'rainbow', name: 'Rainbow', price: 2000, c: ['255,255,255', '255,120,120', '120,120,255'], rainbow: true},
  // levels only
  {id: 'comet', name: 'Comet', price: 0, lv: 10, c: ['255,255,255', '160,235,255', '255,96,196']},
  {id: 'nova', name: 'Supernova', price: 0, lv: 20, c: ['255,252,240', '255,128,64', '170,60,255']}
];
// sheet: the player's sprite sheet; line: what the shop says of him
export const HEROES = [
  {id: 'seven', name: 'Red #7', price: 0, sheet: 'runner', line: 'The original'},
  {id: 'caped', name: 'Captain Blitz', price: 2500, sheet: 'caped', line: 'Gold armour and a red cape'},
  {id: 'holiday', name: 'Holiday Hauler', price: 3000, sheet: 'holiday', line: 'Number 1, with a sack of presents'},
  {id: 'purple', name: 'Purple Rush', price: 3500, sheet: 'purple', line: 'Number 18 in purple and gold'},
  {id: 'rodeo', name: 'Rodeo Rampage', price: 5000, sheet: 'rodeo', line: 'Hat, shades and a fringe jacket'},
  {id: 'eleven', name: 'Blue #11', price: 2000, sheet: 'eleven', line: 'Number 11 in blue and silver'}
];
// the Coin Magnet: each level's price, and its reach (world units from him; 0 without one)
export const MAGNET = {name: 'Coin Magnet', prices: [400, 1000, 2200], reach: [0, 70, 105, 145]};
export const ITEMS = {
  head: {name: 'Head Start', price: 150, yards: 300, line: 'Rocket 300 yards out of the tunnel, untouchable'},
  wind: {name: 'Second Wind', price: 300, line: 'Saved once from a hit (on foot)'}
};
export const suitOf = id => SUITS.find(x => x.id === id) || SUITS[0];
export const flameOf = id => FLAMES.find(x => x.id === id) || FLAMES[0];
export const heroOf = id => HEROES.find(x => x.id === id) || HEROES[0];
const catalogOf = what => {
  const [kind, id] = String(what).split(':');
  if (kind === 'suit') { const x = SUITS.find(s => s.id === id); return x && {kind, item: x, price: x.price}; }
  if (kind === 'flame') { const x = FLAMES.find(f => f.id === id); return x && {kind, item: x, price: x.price}; }
  if (kind === 'hero') { const x = HEROES.find(f => f.id === id); return x && {kind, item: x, price: x.price}; }
  return null;
};
/** The level a look unlocks at (0: it's sold, or unknown). */
export const lockOf = what => { const c = catalogOf(what); return (c && c.item.lv) || 0; };
/** Whether a record has a look: Home Red and Classic, what it bought, and a level look once its level is reached. */
export function owns(rec, what) {
  if (what === 'suit:home' || what === 'flame:classic' || what === 'hero:seven') return true;
  const lv = lockOf(what);
  if (lv) return !!(rec.ch && rec.ch.lv >= lv);
  return rec.shop.own.includes(what);
}
/** The price of `what` for this record: 'suit:<id>', 'flame:<id>', 'hero:<id>', 'magnet' (its next level), 'head', 'wind'; null when
 *  it can't be bought (unknown, owned, or the magnet at its top level). */
export function priceOf(rec, what) {
  if (what === 'magnet') return rec.shop.mag < MAGNET.prices.length ? MAGNET.prices[rec.shop.mag] : null;
  if (what === 'head' || what === 'wind') return rec.shop[what] < 99 ? ITEMS[what].price : null;
  const c = catalogOf(what);
  return c && !c.item.lv && !owns(rec, what) ? c.price : null;
}
/** Buys `what` for a profile: {ok, rec, why ('coins', 'owned', 'level' (a level look: never sold), 'unknown',
 *  'storage')}. Coins go only if it's saved. */
export function buy(what, profile = B.profileKey()) {
  const rec = B.load(profile), price = priceOf(rec, what);
  if (price == null) return {ok: false, rec, why: lockOf(what) && !owns(rec, what) ? 'level' : catalogOf(what) || what === 'magnet' || ITEMS[what] ? 'owned' : 'unknown'};
  if (rec.coins < price) return {ok: false, rec, why: 'coins'};
  const next = {...rec, coins: rec.coins - price, shop: {...rec.shop, own: rec.shop.own.slice()}};
  if (what === 'magnet') next.shop.mag++;
  else if (what === 'head' || what === 'wind') next.shop[what]++;
  else {
    next.shop.own.push(what);
    const [kind, id] = what.split(':');
    next.shop[kind] = id; // (bought is put on)
  }
  if (!B.save(next, profile)) return {ok: false, rec, why: 'storage'};
  return {ok: true, rec: B.load(profile), price};
}
/** Puts on an owned uniform, flame or player: {ok, rec}. */
export function equip(what, profile = B.profileKey()) {
  const rec = B.load(profile), c = catalogOf(what);
  if (!c || !owns(rec, what)) return {ok: false, rec, why: c ? 'locked' : 'unknown'};
  const next = {...rec, shop: {...rec.shop, [c.kind]: c.item.id}};
  if (!B.save(next, profile)) return {ok: false, rec, why: 'storage'};
  return {ok: true, rec: B.load(profile)};
}
/** Uses up one Head Start or Second Wind: true when there was one and it's saved as used. */
export function useItem(kind, profile = B.profileKey()) {
  const rec = B.load(profile);
  if (!ITEMS[kind] || rec.shop[kind] < 1) return false;
  return B.save({...rec, shop: {...rec.shop, [kind]: rec.shop[kind] - 1}}, profile);
}
/** Whether the next run starts with a Head Start (when one's held). */
export function setUseHead(on, profile = B.profileKey()) {
  const rec = B.load(profile);
  return B.save({...rec, shop: {...rec.shop, useHead: !!on}}, profile);
}
/** A run's options from a record (core/blitz.js newRun): the magnet's reach, a Head Start (held and switched on) and a
 *  Second Wind (held). */
export function runOptions(rec) {
  const sh = rec.shop;
  return {magnet: MAGNET.reach[sh.mag] || 0, head: sh.head > 0 && sh.useHead ? ITEMS.head.yards : 0, wind: sh.wind > 0 ? 1 : 0};
}
