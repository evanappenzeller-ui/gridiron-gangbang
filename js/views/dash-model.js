// Home's console dashboard, arranged (Dec 2 2026, Evan: "The floating games you swipe through seems old school", then
// "Console dashboard (PlayStation 5, Xbox, Netflix)"): which game is the hero ("Up next"), which row every other game
// sits in and in what order, and every word and flag on a tile. Everyone's the same: nothing here knows who the phone
// is, so equal inputs give an equal plan on Evan's phone and on anyone else's.
// PURE: no DOM, no storage, no clock of its own and no imports. Everything comes in through arrange(input) and the plan
// that comes out is plain data; views/dashboard.js gathers the input, draws the plan and patches from it, and
// views/dash-hub.js (a game's page) words itself from plan.pages. tools/home/check-dash-rules.cjs runs this in node.
//
// ---------------------------------------------------------------------------------------------------- arrange(input)
//   games     views/games.js gamesFor(): [{id, name, kind: 'daily' | 'anytime' | 'watch', tile, bg, beta?, fresh?
//             ('YYYY-MM-DD': NEW until that local day), cd? (the countdown's words: 'New board in')}], in GAMES order.
//             A game that isn't in it (Rivals on a phone that hasn't said who it is) is nowhere in the plan, whatever
//             the other inputs say.
//   states    {id: views/games.js stateOf(g)}. What's read: kind ('loading' | 'error' | 'new' | 'started' | 'done'),
//             test, pending (its core isn't in yet), chip, gold, place ({rank, of} | null; its `up` is the
//             dashboard's, for telling who passed you), and
//               puzzles  of, left, pts, max, labels, bar ([{f, p}]), grade ('ALL-PRO'), playedElsewhere
//               17-0     picked, of (started); w, l (done)
//               drill    r ('W' | 'L' | 'T'), us, them (done)
//               kick     made, missed (started); made (done)
//               return   yds (done)
//               blitz    yds (done)
//             A game with no state reads as new. A pending one is shown as rec.k has it (below); rec.k's entry
//             may also be passed as the state itself.
//   sigs      {id: signal}: at most one "waiting for you" signal a game, {k, w, text, ...} (signal(k, extra) builds
//             one; SIG has the weights and chips):
//               live     dynasty  made here from `live`, never passed in
//               raid     keep     {n: how many, by: the raider's name (one raid), at: when (ms)}
//               passed   any board game {by: who passed you (a name)}
//               presser  media    {item: {id: 'press:<key>', title, line, poster}}, views/media.js's item (NEW VIDEO on
//                                  the Media Room's card while it's that card's video)
//               upgrade  keep     a finished upgrade not looked at yet
//               pack     dynasty  today's free pack not taken yet
//   live      a Rivals live battle or challenge, or null: {k: 'challenge', id, from, name} (core/rivals-live.js
//             incoming()[0]) or {k: 'battle', id, o, name} (current(), name: nameFor(o)).
//   rec       core/home-record.js read(): pins (Favorites, in order), last ({id: ms last opened; 1 = opened, when
//             isn't known}), n ({id: times opened}), k ({id: {kind, st, chip, gold}}: a tile as it last stood today,
//             shown while that game's state is `pending`), tip (1: the Favorites tip was hidden).
//   facts     what only the dashboard can read, by game; each one optional (a game without them keeps its plain words):
//               dynasty  {ladder}  the next Solo ladder game, 1..30; 31: the ladder's complete
//               keep     {castle, up}  the Castle's level; up: when the upgrade under way ends (ms; 0: none)
//               media    {continuing}  something is part-watched (left out: worked out from `episodes`)
//   newDay    daily.checkDay(): the day has moved on from the puzzles that are loaded.
//   now       the time (ms).
//   left      ms to local midnight (board.js msToMidnight()): every "{left} to go".
//   episodes  what there is to watch (the Media Room's card shows the newest: latestOf), as views/media.js
//             catalogueOf() lists it (press conferences newest week first,
//             then the Happy Meals): [{id, kind: 'press' | 'meal', title, line, badge ('WK 12', '#1'), poster, week,
//             year, w}], w: core/media.js watched(id) ({t, d, at, done}) or null.
//   accent    optional: views/games.js ACCENT ({id: '#B5452F'}); given, the hero and every tile carry it as gc.
//   allDay    optional: overrides HERO_PUZZLES_ALL_DAY (the check's).
//   hero      optional: overrides SHOW_HERO (the check's).
//
// ------------------------------------------------------------------------------------------------------ the plan
//   {hero, rows, pages, cache, ids, shape}
//   hero   null while SHOW_HERO is off (the default since Dec 2 2026), else {id, tier (the rule that chose it, 1-8), eyebrow, test (its sandbox: the eyebrow has "TEST PLAY · " and the
//          dot is gold), name, status: [line], foot: {bar: [{f, p}] | null, marks: ['LIVE' | 'NEW' | 'BETA' | 'TEST']},
//          play: {label, aria, disabled, to}, more: {kind: 'hub', id, icon: 'trophy' | 'info', aria} |
//          {kind: 'decline', id (the challenge's), icon: 'close', aria} | null,
//          art, artPos (object-position), bg, gc, announce ("Up next: 17–0")}
//          line: {text, parts: [{t} | {t, cd: true, soon}]}: cd is the time to midnight (a [data-dh-cd] span, ticked
//          by the dashboard; soon: under an hour, gold); text is the whole line.
//          to:   {kind: 'play', id} (as the game's own Play: Daily Puzzles into today's run, the others their page) |
//                {kind: 'path', path, id} | {kind: 'retry'} | {kind: 'reload'} | {kind: 'accept', inv: {id, from, name}}
//                | null (disabled: loading)
//   rows   [{id: 'daily' | 'anytime' | 'pins' | 'watch', title, meta: line | null, cells, all?}], in that order, an
//          empty row left out. 'watch' is the Media Room's own section (titled so): one 'latest' cell, and all: {label:
//          'See all', aria, to: {kind: 'path', path: '/puzzles/media'}} (the header's link). The Media Room is never the
//          hero, a tile or a Favorite. cells:
//            {kind: 'game', key (the id; 'fav:<id>' in Favorites), id, row, name, fin (a daily game finished today), st (where it stands: its label, the cold-start
//             cache), note (the line shown under the name: Rivals' and Keepfall's signal only, Dec 2 2026), hot (a
//             signal's: the note in gold), chip: {text, tone: 'neutral' | 'wait' | 'live', gold} | null, mark: 'TEST' | 'BETA'
//             | 'NEW' | '', dot: 'live' | 'wait' | '', star (pinned, shown outside Favorites when there's no dot),
//             pinned, bar: [{f, p}] | null, label (the whole tile, spoken), hint: 'dh-hint-pin' | 'dh-hint-move',
//             art, gc, eager (one of the first rendered row's first four), to: {kind: 'hub', id},
//             board: a daily game finished today, today's scoreboard in place of its cover (boardOfTile; the label
//             reads it out) | null}
//            {kind: 'latest', key: 'latest', id (the video's item id; '' till the videos are in), row: 'watch', eyebrow
//             ('LATEST VIDEO' | 'NEW VIDEO' | 'MEDIA ROOM'), name, st ('Week 13 · 12 min left'), sub (the game line
//             under it, or ''), mark ('WK 13'), dot ('wait' while new | ''), share (0..1 watched), go ('Watch' |
//             'Resume' | 'Open'), poster, artPos, label, gc, eager, to: {kind: 'path', path: '/puzzles/media?v=<id>'}}
//            {kind: 'tip', key: 'tip', row, text, hide: {aria}} (Favorites' placeholder, alone in its row)
//   pages  {id: {id, eyebrow, test, name, status, foot, play, more, art, artPos, bg, gc}}: every game worded as if it
//          led (a game's page header and its Play; the hero is pages[its id] with tier and announce).
//   cache  {id: {kind, st, chip, gold}} for core/home-record.js cacheTiles(): the four core games as they stand now
//          (not while pending, never a sandbox's).
//   ids    the games' ids, in order;  shape: shapeOf(plan).
//
// Also exported: statusOf (one tile's words), playOf (a game's Play), signal, liveSignal, spoken, until, ago, isFresh,
// latestOf, shapeOf, cellSig, and the constants below.

// ============================================================================ Switches and constants
/** Daily Puzzles leads until it's finished, then the hero moves on (Evan, Nov 11 2026: "Make the daily puzzles the
 *  first option when launching the app"). true keeps it the hero all day, finished or not. */
export const HERO_PUZZLES_ALL_DAY = false;
/** The hero ("Up next", the suggested game at the top of Home). Off (Evan, Dec 2 2026: "Remove the suggested game at
 *  the top"): the plan's hero is null and every game is in its status row, Daily Puzzles too. true brings it back. */
export const SHOW_HERO = false;
/** A game that goes on and was never opened by this profile wears NEW (as a game just released does). */
export const NEW_UNOPENED = true;
/** "Jump back in" reaches this far back. */
export const RECENT_MS = 7 * 864e5;
/** A finished daily game's tile: how many of today's scoreboard's rows it shows (your row the last when you're lower),
 *  and the line under its title. */
export const BOARD_ROWS = 5;
export const BOARD_SUB = 'Today’s scoreboard';
/** The signals: w, the weight (the heavier leads its row and, of two on a game, is the one shown); chip and its tone. */
export const SIG = {
  live: {w: 100, chip: 'CHALLENGE', tone: 'live'}, // (BATTLE once it's under way)
  raid: {w: 80, chip: 'RAIDED', tone: 'wait'},
  passed: {w: 60, chip: 'PASSED', tone: 'wait'},
  presser: {w: 50, chip: 'NEW VIDEO', tone: 'wait'},
  upgrade: {w: 40, chip: 'BUILT', tone: 'neutral'},
  pack: {w: 30, chip: 'FREE PACK', tone: 'neutral'}
};
/** The rows, in the order they stand: the daily games, then the others (Dec 2 2026, Evan: "Sort on the Home Screen by
 *  daily games and the others"; they were Still to play today, Keep playing, New and Played today). */
export const ROWS = [
  {id: 'daily', title: 'Daily games'}, {id: 'anytime', title: 'Play anytime'}, {id: 'pins', title: 'Favorites'}, {id: 'watch', title: 'Media Room'}
];
/** The Media Room's section: its card's words before anything to watch is in, and its header's link. */
export const MEDIA = {pitch: 'Press conferences and Happy Meals', all: 'See all', allAria: 'Open the Media Room'};
/** Favorites' placeholder, before anything's pinned. */
export const TIP = {text: 'Hold any game to pin it here', hide: 'Hide this tip'};
// What a game says before it's been played or opened.
const FIRST = {puzzles: 'Today’s puzzles', '17-0': 'One lineup a day', drill: 'One drive a day', kick: 'One round of kicks', return: 'One kickoff a day',
  blitz: 'One run a day', dynasty: 'Card battles', keep: 'Build a kingdom', media: 'Videos'};
// A game never opened, as the hero.
const PITCH = {media: 'Every press conference and Happy Meal'};
// A finished daily game's way back in.
const SEE = {puzzles: 'See results', '17-0': 'See your season', drill: 'See the game', kick: 'See your kicks', return: 'See your return', blitz: 'See your run'};
// The hero's second button opens the game's page: its leaderboard (a trophy), or what it's about (Rivals, Keepfall).
const MORE = {puzzles: 'trophy', '17-0': 'trophy', drill: 'trophy', kick: 'trophy', return: 'trophy', blitz: 'trophy', dynasty: 'info', keep: 'info'};
const HOUR = 3600e3, LADDER = 30;
// The games whose tiles show a notification under the name.
const NOTES = new Set(['dynasty', 'keep']);

// ============================================================================ Words
const nf = n => (Number(n) || 0).toLocaleString('en-US');
const plural = (n, w) => `${nf(n)} ${w}${Number(n) === 1 ? '' : 's'}`;
// (core/ui.js ordinal)
function ordinal(n) {
  const v = Math.abs(Math.round(Number(n))), m100 = v % 100, m10 = v % 10;
  return `${n}${(m100 >= 11 && m100 <= 13) ? 'th' : m10 === 1 ? 'st' : m10 === 2 ? 'nd' : m10 === 3 ? 'rd' : 'th'}`;
}
// (core/daily.js andList)
const andList = a => (a.length <= 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1]);
// (views/board.js gradeTitle: 'ALL-PRO' → 'All-Pro')
const gradeWord = g => String(g || '').toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
/** A time to go as the countdowns write it, "5h 12m" (or "12m"; never under "1m"): core/ui.js untilText's twin, so a
 *  line made here and the dashboard's tick say the same. */
export function until(ms) {
  const mins = Math.max(1, Math.ceil(Math.max(0, Number(ms) || 0) / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}
/** The same time, spoken: "5 hours 12 minutes", "1 hour", "12 minutes". */
export function spoken(ms) {
  const mins = Math.max(1, Math.ceil(Math.max(0, Number(ms) || 0) / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return [h ? `${h} hour${h === 1 ? '' : 's'}` : '', m || !h ? `${m} minute${m === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ');
}
/** How long ago: "just now", "12 min ago", "2 h ago", "3 d ago". */
export function ago(ms) {
  const mins = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
  return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.floor(mins / 60)} h ago` : `${Math.floor(mins / 1440)} d ago`;
}
/** Whether a game is still just released at `now` (views/games.js isFresh: the phone's local day before its `fresh`). */
export function isFresh(g, now) {
  if (!g || !g.fresh) return false;
  const t = new Date(now);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` < g.fresh;
}
// A line with the time to midnight in it: "{left}" in the text is where the countdown goes.
function lineOf(text, left) {
  const i = text.indexOf('{left}');
  if (i < 0) return {text, parts: [{t: text}]};
  const cd = until(left), a = text.slice(0, i), b = text.slice(i + 6);
  return {text: a + cd + b, parts: [a && {t: a}, {t: cd, cd: true, soon: left < HOUR}, b && {t: b}].filter(Boolean)};
}
const placeOf = p => (p && Number.isInteger(p.rank) && p.rank >= 1 && p.of >= p.rank ? `${ordinal(p.rank)} of ${nf(p.of)}` : '');
const dot2 = (a, b) => [a, b].filter(Boolean).join(' · ');

// ============================================================================ Signals
/** A signal of kind k, its weight and words filled in: signal('raid', {n: 1, by: 'Mason', at}) →
 *  {k: 'raid', w: 80, text: 'Raided by Mason', n, by, at}. extra.text, given, is kept. null for no such kind. */
export function signal(k, extra = {}) {
  if (!Object.prototype.hasOwnProperty.call(SIG, k)) return null;
  const x = extra || {};
  const text = x.text || (k === 'live' ? (x.battle ? `Battle with ${x.name || 'a rival'}` : `Challenge from ${x.name || 'a rival'}`)
    : k === 'raid' ? (x.n > 1 ? `Raided ${nf(x.n)} times` : x.by ? `Raided by ${x.by}` : 'Raided')
    : k === 'passed' ? `${x.by || 'Someone'} passed you`
    : k === 'presser' ? 'New press conference' : k === 'upgrade' ? 'Upgrade done' : 'Free pack ready');
  return {...x, k, w: SIG[k].w, text};
}
/** Rivals' live signal from `live` (a battle you're in, or a challenge to you), or null. */
export const liveSignal = live => (live && (live.k === 'battle' || live.k === 'challenge') ? signal('live', {battle: live.k === 'battle', name: live.name || '', id: live.id}) : null);

// ============================================================================ The input, made safe to read
const obj = v => (v && typeof v === 'object' ? v : {});
const KINDS = ['loading', 'error', 'new', 'started', 'done'];
function contextOf(input) {
  // (a game of no known kind is one that goes on, so every game has a row)
  const inp = obj(input), games = (Array.isArray(inp.games) ? inp.games : []).filter(g => g && typeof g.id === 'string')
    .map(g => (g.kind === 'daily' || g.kind === 'watch' || g.kind === 'anytime' ? g : {...g, kind: 'anytime'}));
  const rec = obj(inp.rec), now = Number(inp.now) || 0;
  const c = {games, ids: games.map(g => g.id), states: obj(inp.states), sigs: obj(inp.sigs), facts: obj(inp.facts),
    last: obj(rec.last), n: obj(rec.n), kept: obj(rec.k), tip: rec.tip === 1, now, left: Math.max(0, Number(inp.left) || 0),
    newDay: !!inp.newDay, accent: obj(inp.accent), allDay: inp.allDay == null ? HERO_PUZZLES_ALL_DAY : !!inp.allDay,
    showHero: inp.hero == null ? SHOW_HERO : !!inp.hero,
    episodes: (Array.isArray(inp.episodes) ? inp.episodes : []).filter(e => e && typeof e.id === 'string')};
  c.has = id => c.ids.includes(id);
  c.game = id => games.find(g => g.id === id) || null;
  c.at = id => c.ids.indexOf(id); // (GAMES order)
  // (the Media Room is a section of its own, never a tile: a pin from before stays in the record, unshown)
  c.pins = [...new Set((Array.isArray(rec.pins) ? rec.pins : []).filter(id => c.has(id) && c.game(id).kind !== 'watch'))];
  c.pinned = Array.isArray(rec.pins) && rec.pins.length > 0; // (anything pinned at all: the tip's gone)
  c.live = c.has('dynasty') && inp.live && (inp.live.k === 'battle' || inp.live.k === 'challenge') ? inp.live : null;
  c.opened = id => Number(c.last[id]) > 0;
  c.plays = id => Number(c.n[id]) || 0;
  c.fresh = g => isFresh(g, now);
  // A game's state: its own; while its core isn't in, the tile as it last stood today (rec.k); else new. (Kept words
  // handed in as the state itself, {kind, st, chip, gold}, are taken the same way: no real state has an `st`.)
  const keptAs = k => ({kind: k.kind, cached: true, st: String(k.st || ''), chip: String(k.chip || ''), gold: !!k.gold});
  const plays = k => ['new', 'started', 'done'].includes(k.kind);
  c.state = id => {
    const s = obj(c.states[id]), k = obj(c.kept[id]);
    if (typeof s.st === 'string' && plays(s)) return keptAs(s);
    if (s.pending && plays(k)) return keptAs(k);
    return KINDS.includes(s.kind) ? s : {...s, kind: 'new'};
  };
  // A game's signal: Rivals' live one before any other; one that isn't a signal is none.
  c.sig = id => {
    if (id === 'dynasty' && c.live) return liveSignal(c.live);
    const s = c.sigs[id];
    return s && typeof s === 'object' && Object.prototype.hasOwnProperty.call(SIG, s.k) && s.k !== 'live' ? {...s, w: Number(s.w) || SIG[s.k].w, text: s.text || signal(s.k, s).text} : null;
  };
  return c;
}

// ============================================================================ A tile's words (§5)
// What a game says for itself, no signal on it: {st (under its name), say (the same, spelled out), chip, gold, bar,
// togo (a daily game still to play: its label adds the time to go)}.
function ownWords(c, g) {
  const s = c.state(g.id), f = obj(c.facts[g.id]), k = s.kind, first = FIRST[g.id] || '';
  const place = placeOf(s.place), going = k === 'started' ? 'IN PROGRESS' : '';
  if (g.kind === 'daily') {
    const togo = k !== 'done';
    if (s.cached) return {st: s.st || first, say: s.st || first, chip: s.chip, gold: s.gold, togo};
    if (g.id === 'puzzles') {
      // (a new day waiting: with no hero to say so, its tile does, in Still to play; its page's Play loads them)
      if (c.newDay) return {st: 'New puzzles are here', say: 'New puzzles are here', chip: 'NEW PUZZLES', gold: true};
      if (k === 'loading') return {st: 'Loading…', say: 'Loading'};
      if (k === 'error') return {st: 'Offline', say: 'Offline'};
      const of = Number(s.of) || 0, pts = nf(s.pts);
      if (k === 'new') return {st: of ? plural(of, 'puzzle') : first, say: of ? plural(of, 'puzzle') : first, togo};
      if (k === 'started') return {st: `${nf(s.left)} of ${nf(of)} left`, say: `${nf(s.left)} of ${plural(of, 'puzzle')} left`, chip: going, bar: Array.isArray(s.bar) && s.bar.length ? s.bar : null, togo};
      if (s.playedElsewhere) return {st: `${pts} pts · other phone`, say: `Played on another phone: ${plural(s.pts, 'point')}`, chip: s.chip || `${pts} PTS`};
      return {st: dot2(`${pts} pts`, place), say: `Played today: ${pts} of ${plural(s.max, 'point')}${place ? `, ${place}` : ''}`, chip: s.chip || `${pts} PTS`, gold: !!s.gold};
    }
    if (k !== 'done') {
      const st = k !== 'started' ? first : g.id === '17-0' ? `${nf(s.picked)} of ${nf(s.of || 5)} picked` : g.id === 'kick' ? `${nf(s.made)} made, ${nf(s.missed)} missed` : 'Under way';
      return {st, say: st + (k === 'started' && g.id === 'kick' ? ' so far' : ''), chip: going, togo};
    }
    let st = '', say = '';
    if (g.id === '17-0') { st = `${nf(s.w)}–${nf(s.l)}`; say = `${plural(s.w, 'win')}, ${nf(s.l)} loss${Number(s.l) === 1 ? '' : 'es'}`; }
    else if (g.id === 'drill') {
      const how = s.r === 'W' ? 'Won' : s.r === 'T' ? 'Tied' : 'Lost', score = s.us != null && s.them != null;
      st = score ? `${how} ${nf(s.us)}–${nf(s.them)}` : how; say = score ? `${how.toLowerCase()} ${nf(s.us)} to ${nf(s.them)}` : how.toLowerCase();
    } else if (g.id === 'kick') st = say = `${nf(s.made)} made`;
    else if (g.id === 'return' || g.id === 'blitz') { st = `${nf(s.yds)} yds`; say = plural(s.yds, 'yard'); }
    else st = say = 'Played';
    return {st: dot2(st, place), say: `Played today: ${say}${place ? `, ${place}` : ''}`, chip: s.chip || '', gold: !!s.gold};
  }
  if (g.id === 'dynasty') {
    const n = Number(f.ladder) || 0, st = !n ? first : n > LADDER ? 'Ladder complete' : `Ladder game ${nf(n)}`;
    return {st, say: st};
  }
  if (g.id === 'keep') {
    const up = Number(f.up) || 0;
    if (up > c.now) return {st: `Upgrade in ${until(up - c.now)}`, say: `Upgrade in ${spoken(up - c.now)}`};
    return Number(f.castle) > 0 ? {st: `Castle level ${nf(f.castle)}`, say: `Castle level ${nf(f.castle)}`} : {st: first, say: first};
  }
  if (g.id === 'media') {
    const on = f.continuing != null ? !!f.continuing : c.episodes.some(continuing);
    return {st: on ? 'Continue watching' : first, say: on ? 'Continue watching' : first};
  }
  return {st: first, say: first};
}
// The mark in a tile's top left corner (one): its sandbox, BETA, or NEW (just released; one that goes on, never opened).
function markOf(c, g) {
  if (c.state(g.id).test) return 'TEST';
  if (g.beta) return 'BETA';
  return c.fresh(g) || (NEW_UNOPENED && g.kind === 'anytime' && !c.opened(g.id)) ? 'NEW' : '';
}
/** One tile's words and flags (§5): {name, st, hot, chip, mark, dot, star, pinned, bar, label}. input as arrange's;
 *  row: the row it's in ('pins': Favorites, where the star isn't shown). */
export function statusOf(input, id, row = '') {
  const c = contextOf(input), g = c.game(id);
  return g ? tileWords(c, g, row) : null;
}
function tileWords(c, g, row) {
  const own = ownWords(c, g), sig = c.sig(g.id), mark = markOf(c, g), pinned = c.pins.includes(g.id);
  let chip = own.chip ? {text: own.chip, tone: 'neutral', gold: !!own.gold} : null, dot = '', waiting = '';
  if (sig) {
    const def = SIG[sig.k];
    chip = {text: sig.k === 'live' && sig.battle ? 'BATTLE' : def.chip, tone: def.tone, gold: false};
    dot = sig.k === 'live' ? 'live' : 'wait';
    waiting = sig.k === 'presser' && sig.item && sig.item.title ? `${sig.text}: ${sig.item.title}` : sig.text;
  }
  const star = pinned && row !== 'pins' && !dot;
  // (a signal's words stand in for the game's own, in its label as on the tile)
  const said = [`${g.name}${mark === 'BETA' ? ' (beta)' : mark === 'NEW' ? ' (new)' : ''}`, mark === 'TEST' ? 'Test play' : '', waiting || own.say,
    own.togo && !waiting ? `${spoken(c.left)} to go` : '', pinned && row !== 'pins' ? 'Pinned to Favorites' : ''];
  // (under the tile, only Rivals and Keepfall say anything, and only what's waiting: Dec 2 2026, Evan: "Remove the text under
  // each game card. Only the Keepfall and Rivals game modes should have notifications underneath them")
  const note = sig && NOTES.has(g.id) ? sig.text : '';
  return {name: g.name, st: sig ? sig.text : own.st, note, hot: !!sig, chip, mark, dot, star, pinned, bar: !sig && own.bar ? own.bar : null,
    label: said.filter(Boolean).join('. ') + '.'};
}

// ============================================================================ A game's Play (§8)
// (a verb and the game read as one: "Continue Kick It"; the longer ones name it after: "See your kicks: Kick It")
const simple = ['Play', 'Continue', 'Watch', 'Loading'];
const playAs = (label, name, to) => ({label, aria: simple.includes(label) ? `${label} ${name}` : `${label}: ${name}`, disabled: !to, to});
/** A game's Play as it stands: {label, aria, disabled, to} (the hero's button and its page's). input as arrange's. */
export function playOf(input, id) {
  const c = contextOf(input), g = c.game(id);
  return g ? playFor(c, g) : null;
}
function playFor(c, g) {
  const s = c.state(g.id), sig = c.sig(g.id), k = s.kind, own = {kind: 'play', id: g.id};
  if (g.id === 'puzzles') {
    if (c.newDay) return playAs('Load new puzzles', g.name, {kind: 'reload'});
    if (k === 'loading') return playAs('Loading', g.name, null);
    if (k === 'error') return playAs('Try again', g.name, {kind: 'retry'});
    if (s.test) return playAs('Test day', g.name, {kind: 'path', path: '/puzzles/daily', id: g.id});
    if (k !== 'done') return playAs(k === 'started' ? 'Continue' : 'Play', g.name, own);
    return s.playedElsewhere ? playAs('See the leaderboard', g.name, {kind: 'path', path: '/puzzles/daily', id: g.id})
      : playAs(SEE.puzzles, g.name, {kind: 'path', path: '/puzzles/results', id: g.id});
  }
  if (g.kind === 'daily') return playAs(k === 'done' ? SEE[g.id] || 'Open' : k === 'started' ? 'Continue' : 'Play', g.name, own);
  if (g.id === 'dynasty' && c.live) {
    const L = c.live, who = L.name || 'a rival';
    return L.k === 'battle' ? playAs('Back to the table', g.name, {kind: 'path', path: `/puzzles/dynasty/battle/${L.id}`, id: g.id})
      : {...playAs('Accept', g.name, {kind: 'accept', inv: {id: L.id, from: L.from, name: L.name}}), aria: `Accept ${who}’s live challenge`};
  }
  if (g.kind === 'watch') {
    const it = sig && sig.k === 'presser' ? sig.item : null;
    return it && it.id ? playAs('Watch', it.title || g.name, {kind: 'path', path: `/puzzles/media?v=${it.id}`, id: g.id}) : playAs('Watch', g.name, own);
  }
  if (sig && sig.k === 'passed') return playAs('Run it back', g.name, own);
  if (sig && sig.k === 'raid') return playAs('See your realm', g.name, own);
  return playAs('Play', g.name, own);
}

// ============================================================================ A game as the hero (§3)
// Every game worded as if it led: the hero is the chosen one's, and a game's page takes its header from the same.
function pageOf(c, g) {
  const s = c.state(g.id), sig = c.sig(g.id), k = s.kind, f = obj(c.facts[g.id]), own = ownWords(c, g), first = FIRST[g.id] || '';
  const L = t => lineOf(t, c.left), place = placeOf(s.place);
  let eyebrow = '', name = g.name, lines = [], bar = null, art = g.tile || '', artPos = '50% 0', live = false;
  if (g.id === 'puzzles') {
    if (c.newDay) { eyebrow = 'NEW PUZZLES ARE HERE'; lines = ['Today’s puzzles are ready.']; }
    else if (k === 'loading') { eyebrow = 'TODAY’S PUZZLES'; lines = ['Getting today’s puzzles…']; }
    else if (k === 'error') { eyebrow = 'TODAY’S PUZZLES'; lines = ['Can’t reach the puzzles. They need a connection the first time.']; }
    else if (k === 'done') {
      eyebrow = 'DONE FOR TODAY';
      lines = [s.playedElsewhere ? `${plural(s.pts, 'point')} · played on another phone`
        : [`${nf(s.pts)} of ${nf(s.max)}`, gradeWord(s.grade), place && `${place} today`].filter(Boolean).join(' · '), 'New puzzles in {left}'];
      bar = !s.playedElsewhere && Array.isArray(s.bar) && s.bar.length ? s.bar : null;
    } else {
      const of = Number(s.of) || 0, names = Array.isArray(s.labels) ? s.labels.filter(Boolean) : [];
      eyebrow = k === 'started' ? 'FINISH TODAY’S PUZZLES' : 'TODAY’S PUZZLES';
      lines = k === 'started' ? [`${nf(s.left)} of ${plural(of, 'puzzle')} left · {left} to go`]
        : [[of ? plural(of, 'puzzle') : '', Number(s.max) > 0 ? plural(s.max, 'point') : '', '{left} to go'].filter(Boolean).join(' · '), names.length ? andList(names) : ''];
      bar = Array.isArray(s.bar) && s.bar.length ? s.bar : null;
    }
  } else if (g.kind === 'daily') {
    if (k === 'done') {
      eyebrow = 'PLAYED TODAY';
      const passed = sig && sig.k === 'passed' ? dot2(sig.text, place && `now ${place} today`) : '';
      lines = [passed || (own.st ? `${own.st}${place && !s.cached ? ' today' : ''}` : 'Played today'), g.cd ? `${g.cd} {left}` : ''];
    } else {
      eyebrow = k === 'started' ? 'PICK UP WHERE YOU LEFT OFF' : 'STILL TO PLAY TODAY';
      lines = [`${own.st || first} · {left} to go`];
    }
  } else if (g.id === 'dynasty' && c.live) {
    live = true;
    eyebrow = c.live.k === 'battle' ? 'LIVE BATTLE' : 'LIVE CHALLENGE';
    lines = [c.live.k === 'battle' ? `You vs ${c.live.name || 'a rival'}` : `${c.live.name || 'A rival'} challenged you to a live battle`];
  } else if (sig && sig.k === 'raid') {
    eyebrow = 'WAITING FOR YOU';
    lines = [sig.n > 1 ? `Raided ${nf(sig.n)} times since you were last there` : sig.text + (Number(sig.at) > 0 && sig.at <= c.now ? ` ${ago(c.now - sig.at)}` : '')];
  } else if (sig && sig.k === 'passed') {
    eyebrow = 'WAITING FOR YOU';
    const p = placeOf(f.place);
    lines = [dot2(sig.text, p && `now ${p} today`)];
  } else if (sig && sig.k === 'presser') {
    eyebrow = 'NEW PRESS CONFERENCE';
    const it = obj(sig.item);
    if (it.title) name = it.title;
    lines = [it.line || sig.text];
    if (it.poster) { art = it.poster; artPos = '50% 30%'; }
  } else if (g.kind === 'watch') {
    eyebrow = c.fresh(g) && !c.opened(g.id) ? 'NEW' : 'WATCH';
    lines = [PITCH[g.id] || first];
  } else if (!c.opened(g.id) && !sig) {
    eyebrow = 'NEW';
    lines = [PITCH[g.id] || first];
  } else {
    eyebrow = 'JUMP BACK IN';
    if (g.id === 'dynasty') {
      const n = Number(f.ladder) || 0;
      lines = [!n ? first : n > LADDER ? 'Ladder complete' : `Solo ladder · game ${nf(n)} of ${LADDER}`, sig && sig.k === 'pack' ? 'Your free pack is ready' : ''];
    } else if (g.id === 'keep') {
      const up = Number(f.up) || 0, built = (sig && sig.k === 'upgrade') || (up > 0 && up <= c.now);
      lines = [Number(f.castle) > 0 ? `Castle level ${nf(f.castle)}` : first, built ? 'An upgrade is finished' : up > c.now ? `Upgrade done in ${until(up - c.now)}` : ''];
    } else lines = [own.st || first];
  }
  // (the foot's marks; NEW isn't said twice when the eyebrow says it)
  const test = !!s.test, isNew = c.fresh(g) || (NEW_UNOPENED && g.kind === 'anytime' && !c.opened(g.id));
  const marks = [live ? 'LIVE' : '', isNew && eyebrow !== 'NEW' ? 'NEW' : '', g.beta ? 'BETA' : '', test ? 'TEST' : ''].filter(Boolean);
  const more = live && c.live.k === 'challenge' ? {kind: 'decline', id: c.live.id, icon: 'close', aria: `Decline ${c.live.name || 'a rival'}’s live challenge`}
    : MORE[g.id] ? {kind: 'hub', id: g.id, icon: MORE[g.id], aria: `${g.name}: ${MORE[g.id] === 'trophy' ? 'leaderboard' : 'about'} and more`} : null;
  return {id: g.id, eyebrow: (test ? 'TEST PLAY · ' : '') + eyebrow, test, name, status: lines.filter(Boolean).map(L), foot: {bar, marks},
    play: playFor(c, g), more, art, artPos, bg: g.bg || '', gc: c.accent[g.id] || ''};
}

// ============================================================================ Who gets the hero (§3)
// The first rule that finds a game wins: [the game, the rule's number].
function heroOf(c) {
  const kind = id => c.state(id).kind, order = (a, b) => c.at(a.id) - c.at(b.id);
  const lastOf = g => Number(c.last[g.id]) || 0;
  // (the Media Room never leads: it has its own section, its newest video there, NEW on it when it's new)
  const games = c.games.filter(g => g.kind !== 'watch');
  const daily = games.filter(g => g.kind === 'daily'), P = c.game('puzzles');
  // 1. Daily Puzzles until it's finished (while it loads too, and when a new day's are waiting)
  if (P && (c.newDay || kind('puzzles') !== 'done' || c.allDay)) return [P, kind('puzzles') === 'done' && !c.newDay ? 8 : 1];
  // 2. a live Rivals battle or challenge
  if (c.live) return [c.game('dynasty'), 2];
  // 3. a daily game under way: the one opened last
  const going = daily.filter(g => kind(g.id) === 'started').sort((a, b) => lastOf(b) - lastOf(a) || order(a, b));
  if (going.length) return [going[0], 3];
  // 4. something waiting: a raid, being passed on a game you can run again. Being passed on a one-a-day game never
  // leads (it can't be played again): it moves that tile instead.
  const waiting = games.map(g => ({g, s: c.sig(g.id)})).filter(x => x.s && (x.s.k === 'raid' || (x.s.k === 'passed' && x.g.kind !== 'daily')))
    .sort((a, b) => b.s.w - a.s.w || (Number(b.s.at) || 0) - (Number(a.s.at) || 0) || order(a.g, b.g));
  if (waiting.length) return [waiting[0].g, 4];
  // 5. a daily game not played today: the one played most
  const todo = daily.filter(g => kind(g.id) !== 'done').sort((a, b) => c.plays(b.id) - c.plays(a.id) || order(a, b));
  if (todo.length) return [todo[0], 5];
  // 6. something new: just released or in beta, and never opened here (the just released first)
  const fresh = games.filter(g => (c.fresh(g) || g.beta) && !c.opened(g.id) && g.kind !== 'daily').sort((a, b) => (c.fresh(b) ? 1 : 0) - (c.fresh(a) ? 1 : 0) || order(a, b));
  if (fresh.length) return [fresh[0], 6];
  // 7. a game that goes on: something ready in it (a finished upgrade, a free pack) or opened this week
  const ready = g => { const s = c.sig(g.id); return s && (s.k === 'upgrade' || s.k === 'pack') ? s.w : 0; };
  const back = games.filter(g => g.kind === 'anytime' && (ready(g) || (lastOf(g) > 1 && c.now - lastOf(g) <= RECENT_MS)))
    .sort((a, b) => ready(b) - ready(a) || lastOf(b) - lastOf(a) || order(a, b));
  if (back.length) return [back[0], 7];
  // 8. done for today
  return [P || games[0] || null, 8];
}

// ============================================================================ The Media Room's section (§6)
// (Dec 2 2026, Evan: "Make the media room its own section on the home page and only preview the latest video upload.
// The rest can be removed")
// Part way through, as core/media.js resumeAt has it: past the first 5 s, more than 10 s from the end, not finished.
const continuing = e => { const w = e && e.w; return !!w && !w.done && Number(w.d) > 0 && w.t >= 5 && w.t < w.d - 10; };
/** The newest video: the press conference of the latest week (the newest season first); with none, the first
 *  there is (a Happy Meal). null: nothing to watch yet. */
export function latestOf(episodes) {
  const list = (Array.isArray(episodes) ? episodes : []).filter(e => e && typeof e.id === 'string');
  const press = list.map((e, i) => ({e, i})).filter(x => x.e.kind === 'press')
    .sort((a, b) => (Number(b.e.year) || 0) - (Number(a.e.year) || 0) || (Number(b.e.week) || 0) - (Number(a.e.week) || 0) || a.i - b.i);
  return press.length ? press[0].e : list[0] || null;
}
// The section's one card: the newest video (or, till the videos are in, the Media Room itself). Its key never changes,
// so a newer video coming in is written over it in place.
function latestCell(c) {
  const g = c.game('media'), e = latestOf(c.episodes), sig = c.sig('media');
  const base = {kind: 'latest', key: 'latest', row: 'watch', eager: false, gc: c.accent.media || ''};
  if (!e) {
    return {...base, id: '', eyebrow: 'MEDIA ROOM', name: g.name, st: MEDIA.pitch, mark: '', dot: '', share: 0, go: 'Open',
      poster: g.tile || '', artPos: '50% 0', label: `${g.name}. ${MEDIA.pitch}.`, to: {kind: 'path', path: '/puzzles/media'}};
  }
  const w = e.w, on = continuing(e), mins = on ? Math.max(1, Math.ceil((w.d - w.t) / 60)) : 0;
  const isNew = !!(sig && sig.k === 'presser' && sig.item && sig.item.id === e.id && !w);
  const week = e.kind === 'press' && Number(e.week) > 0 ? `Week ${e.week}` : '';
  const how = on ? `${mins} min left` : w && w.done ? 'Watched' : '';
  const said = on ? `${plural(mins, 'minute')} left` : how;
  const line = e.line && e.line !== week ? e.line : '';
  return {...base, id: e.id, eyebrow: isNew ? 'NEW VIDEO' : 'LATEST VIDEO', name: e.title || 'Video', st: dot2(week, how) || line,
    sub: week || how ? line : '', mark: e.badge || '', dot: isNew ? 'wait' : '', share: on ? Math.max(0, Math.min(1, w.t / w.d)) : w && w.done ? 1 : 0,
    go: on ? 'Resume' : 'Watch', poster: e.poster || g.tile || '', artPos: '50% 30%',
    label: [`${isNew ? 'New video' : 'Latest video'}: ${e.title || 'Video'}`, week, line, said].filter(Boolean).join('. ') + '.',
    to: {kind: 'path', path: `/puzzles/media?v=${e.id}`}};
}

// ============================================================================ The rows (§4)
// A daily game finished today shows today's scoreboard in place of its cover (Dec 3 2026, Evan: "Once a daily game is
// completed, the user should see the scoreboard in place of its cover. There should be a title at the top so users know
// what the scoreboard is referring to"): {title (the game's name), sub ("Today's scoreboard"), rows (the first
// BOARD_ROWS of today's board, your row in the last place when you're further down: [{rank, name, val, me}]), of (how
// many are on it), note (what stands in the rows' place: 'Loading…' while the board or the game's core isn't in,
// 'Scoreboard offline', 'No scores yet'), say (the board in words, for the tile's label)}. Its rows are the state's,
// which each game's core takes from the board as this phone may see it (daily.LB.raw: views/games.js).
function boardOfTile(c, g) {
  const s = c.state(g.id), all = (Array.isArray(s.rows) ? s.rows : []).filter(r => r && typeof r === 'object');
  const me = all.find(r => r.me);
  let top = all.slice(0, BOARD_ROWS);
  if (me && !top.includes(me)) top = [...all.slice(0, BOARD_ROWS - 1), me];
  const rows = top.map(r => ({rank: Number(r.rank) || 0, name: String(r.name || ''), val: String(r.val == null ? '' : r.val), me: !!r.me}));
  const note = rows.length ? '' : s.cached || s.pending || !s.board || s.board === 'loading' ? 'Loading…' : s.board === 'ready' ? 'No scores yet' : 'Scoreboard offline';
  const say = rows.length ? `Today's scoreboard: ${rows.map(r => `${ordinal(r.rank)} ${r.me ? 'you' : r.name}, ${r.val}`).join('; ')}.` : '';
  return {title: g.name || '', sub: BOARD_SUB, rows, of: all.length, note, say};
}
function gameCell(c, g, row) {
  const w = tileWords(c, g, row);
  const fin = g.kind === 'daily' && c.state(g.id).kind === 'done' && !(g.id === 'puzzles' && c.newDay);
  const board = fin ? boardOfTile(c, g) : null;
  return {kind: 'game', key: row === 'pins' ? 'fav:' + g.id : g.id, id: g.id, row, fin, ...w, board,
    label: board && board.say ? `${w.label} ${board.say}` : w.label, hint: row === 'pins' ? 'dh-hint-move' : 'dh-hint-pin',
    art: g.tile || '', gc: c.accent[g.id] || '', eager: false,
    to: g.kind === 'watch' ? {kind: 'path', path: `/puzzles/${g.id}`, id: g.id} : {kind: 'hub', id: g.id}};
}
function rowsOf(c, heroId) {
  // (Daily Puzzles with a new day waiting is still to play, whatever yesterday's say)
  const kind = id => (id === 'puzzles' && c.newDay ? 'new' : c.state(id).kind), order = (a, b) => c.at(a.id) - c.at(b.id);
  const lastOf = g => Number(c.last[g.id]) || 0, weight = g => { const s = c.sig(g.id); return s ? s.w : 0; };
  const rest = c.games.filter(g => g.id !== heroId);
  // a signal puts its game first in its row, the heavier before the lighter
  const lead = (a, b) => weight(b) - weight(a);
  // Daily games: the ones still to play today first (started, the one opened last first; then the ones played most), then
  // the ones played today. Play anytime: the games that go on, something waiting in one first, then opened (the latest
  // first), then never opened (the just released first).
  const togo = rest.filter(g => g.kind === 'daily' && kind(g.id) !== 'done')
    .sort((a, b) => lead(a, b) || (kind(b.id) === 'started' ? 1 : 0) - (kind(a.id) === 'started' ? 1 : 0)
      || (kind(a.id) === 'started' ? lastOf(b) - lastOf(a) : 0) || c.plays(b.id) - c.plays(a.id) || order(a, b));
  const played = rest.filter(g => g.kind === 'daily' && kind(g.id) === 'done').sort((a, b) => lead(a, b) || order(a, b));
  const lists = {
    daily: [...togo, ...played],
    anytime: rest.filter(g => g.kind === 'anytime').sort((a, b) => lead(a, b) || (c.opened(b.id) ? 1 : 0) - (c.opened(a.id) ? 1 : 0)
      || lastOf(b) - lastOf(a) || (c.fresh(b) ? 1 : 0) - (c.fresh(a) ? 1 : 0) || order(a, b)),
    pins: c.pins.map(id => c.game(id)),
    watch: [] // (the Media Room's section: its own card, below)
  };
  const L = t => lineOf(t, c.left);
  const metas = {daily: togo.length ? L(`${nf(togo.length)} left · resets in {left}`) : L('New games in {left}')};
  const rows = [];
  ROWS.forEach(r => {
    let cells = lists[r.id].map(g => gameCell(c, g, r.id));
    if (r.id === 'watch') cells = c.has('media') ? [latestCell(c)] : [];
    if (r.id === 'pins' && !cells.length && !c.pinned && !c.tip) cells = [{kind: 'tip', key: 'tip', row: 'pins', text: TIP.text, hide: {aria: TIP.hide}}];
    if (cells.length) rows.push({id: r.id, title: r.title, meta: metas[r.id] || null, cells, ...(r.id === 'watch' ? {all: {label: MEDIA.all, aria: MEDIA.allAria, to: {kind: 'path', path: '/puzzles/media'}}} : {})});
  });
  const first = rows.find(r => r.cells.some(x => x.kind !== 'tip'));
  if (first) first.cells.filter(x => x.kind !== 'tip').slice(0, 4).forEach(x => { x.eager = true; });
  return rows;
}

// ============================================================================ The plan
/** The plan's structure as one string: the hero's game and rule, and each row's cells in order. Two plans with the
 *  same shape differ only in words and flags, and are patched in place. */
export const shapeOf = plan => `${plan && plan.hero ? `${plan.hero.id}@${plan.hero.tier}` : '-'}|${((plan && plan.rows) || []).map(r => `${r.id}:${r.cells.map(x => x.key).join(',')}`).join('|')}`;
/** What a cell shows, as one string: when it's the same, there's nothing to write. */
export function cellSig(x) {
  if (!x) return '';
  if (x.kind === 'tip') return 'tip|' + x.text;
  if (x.kind === 'latest') return ['lv', x.id, x.eyebrow, x.mark, x.dot, x.share ? x.share.toFixed(3) : 0, x.name, x.st, x.sub || '', x.go, x.label, x.poster, x.artPos].join('|');
  const b = x.board ? ['B', x.board.title, x.board.note, x.board.of, ...x.board.rows.map(r => `${r.rank}/${r.name}/${r.val}/${r.me ? 1 : 0}`)].join('~') : '';
  return [b, x.mark, x.dot, x.star ? 1 : 0, x.chip ? `${x.chip.text}/${x.chip.tone}/${x.chip.gold ? 1 : 0}` : '', x.bar ? x.bar.map(b => `${(Number(b.f) || 0).toFixed(3)}${b.p ? 'p' : ''}`).join(',') : '',
    x.name, x.st, x.note, x.hot ? 1 : 0, x.label, x.art, x.hint].join('|');
}
/** Home as it should stand now: {hero, rows, pages, cache, ids, shape} (the top of this file has every field). */
export function arrange(input) {
  const c = contextOf(input);
  const pages = {};
  c.games.forEach(g => { pages[g.id] = pageOf(c, g); });
  const [hg, tier] = c.showHero ? heroOf(c) : [null, 0];
  const hero = hg ? {...pages[hg.id], tier, announce: `Up next: ${pages[hg.id].name}`} : null;
  const rows = rowsOf(c, hg ? hg.id : '');
  // the four core games as they stand, for the next cold start (a sandbox's never; a core not in yet keeps what's kept)
  const cache = {};
  c.games.forEach(g => {
    const s = c.state(g.id), raw = obj(c.states[g.id]);
    if (g.kind !== 'daily' || g.id === 'puzzles' || raw.pending || s.cached || s.test) return;
    const w = ownWords(c, g);
    cache[g.id] = {kind: s.kind, st: w.st || '', chip: w.chip || '', gold: w.gold ? 1 : 0};
  });
  // the hero's game as a tile (it's in no row): what its tile says while this plan waits behind another (dashboard.js patchLoose)
  const heroTile = hg ? gameCell(c, hg, hg.kind === 'watch' ? 'watch' : hg.kind === 'anytime' ? 'anytime' : 'daily') : null;
  const plan = {hero, rows, pages, cache, ids: c.ids.slice(), heroTile};
  plan.shape = shapeOf(plan);
  return plan;
}
