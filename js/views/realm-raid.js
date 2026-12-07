// An attack on one of the computer's realms or, from Nov 5 2026, another player's (#/realm/raid/p:<profile>: core/realm.js
// playerRealm, finishPlayerRaid posts what it took for their realm to take off itself) (core/realm-battle.js plays it; views/realm-3d.js draws it), over The
// Keep (a cover over Daily Games), the owner's alone: the realm you're attacking fills the screen, your army along the bottom. Pick a kind
// of soldier and tap round the edge of the lot to send one (hold to keep sending); red shows where you can't. The
// clock (three minutes) starts with the first. It ends when the clock does, when everything's down, or when no one's
// left; or End. What you carry off goes into your storage (what won't fit, to your coffers), the attack into your
// Chronicle, the glory onto your house. Leaving before the first soldier goes costs nothing; leaving after ends it.
import * as ui from '../core/ui.js';
import * as daily from '../core/daily.js';
import * as data from '../core/data.js';
import * as F from '../core/realm.js';
import {makeBattle} from '../core/realm-battle.js';
import {isExpedition, expeditionTarget, recordExpedition} from '../core/realm-expedition.js';
import {houseOf, houseName, MY_HOUSE, dur, picOf, curHTML, starsHTML} from './realm.js';
import {heroIcon} from './realm-heroes.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nf = n => Math.round(Number(n) || 0).toLocaleString('en-US');
const ST = new WeakMap();
let D3 = null;
const DEPLOY_ORDER = [...F.TROOP_ORDER, ...F.HERO_ORDER.map(k => 'hero_' + k)];
// The raid's speed (the owner, Oct 22 2026): the button by the clock steps it 1×, 2×, 4×; this phone remembers it.
const SPEEDS = [1, 2, 4], SPEED_KEY = 'gg-rl-speed';
const savedSpeed = () => { const v = Number(ui.lsGet(SPEED_KEY)); return SPEEDS.includes(v) ? v : 1; };
function speedBtn(st) {
  const b = st.el.querySelector('[data-rlr-speed]');
  b.textContent = `${st.speed}×`;
  b.setAttribute('aria-label', `Raid speed ${st.speed} times: tap to change`);
  b.classList.toggle('is-fast', st.speed > 1);
}

/** Why realm key can't be attacked (or scouted) from realm s yet, or '': raids open at Castle level 3 (ATTACK_AT; the owner, Oct 22
 *  2026), and a realm more than a level above your Castle waits for it. */
export function lockedWhy(s, key) {
  if (isExpedition(key)) return data.isOwner() ? expeditionTarget(s, key).why || '' : 'That attack is unavailable.';
  if (!F.attackOpen(s)) return `Raids open at Castle level ${F.ATTACK_AT}.`;
  if (F.dailyAttackWhy(s)) return F.DAILY_ATTACK_USED;
  // (another player's realm: in reach, not raided by you today, not in a truce: core/realm.js playerRealm)
  if (F.isPvp(key)) { const why = F.attackWhy(s, key); return why ? (/[.!]$/.test(why) ? why : `${why}.`) : ''; }
  const bot = F.BOTS.find(b => b.k === key);
  return bot && !F.canTarget(s, bot) ? `${bot.name} opens at Castle level ${F.targetAt(bot)}.` : '';
}
/** The realm being attacked and what it holds: {key, name, base, loot, th} or {why}. */
const targetOf = (key, now = Date.now()) => F.realmOf(key, F.mine(), now);

function shellHTML() {
  return `<div class="rl rlr" data-no-swipe>`
    + `<div class="rl-gl" aria-hidden="true"><div class="rl-loading">Scouting…</div></div>`
    + `<div class="rl-tags" aria-hidden="true"></div>`
    + `<div class="rlr-top"><button type="button" class="rlr-quit" data-rlr-quit>Leave</button>`
    + `<div class="rlr-who" data-rlr-who></div><button type="button" class="rlr-speed" data-rlr-speed></button><div class="rlr-clock" data-rlr-clock>3:00</div></div>`
    + `<div class="rlr-score" data-rlr-score></div>`
    + `<div class="rlr-troops" data-rlr-troops role="radiogroup" aria-label="Who to send"></div>`
    + `<div class="rlr-msg" data-rlr-msg hidden></div>`
    + `<div class="rlr-end" data-rlr-end hidden></div></div>`;
}
function troopsHTML(st) {
  const B = st.B;
  return DEPLOY_ORDER.filter(t => (B.left[t] || 0) + (B.used[t] || 0) > 0).map(t => {
    const k = t.startsWith('hero_') ? t.slice(5) : null, hero = k && F.HEROES[k];
    const color = st.heroDragons?.[k]?.color;
    return `<button type="button" class="rlr-t${hero ? ' is-hero' : ''}${st.pick === t ? ' is-on' : ''}${B.left[t] ? '' : ' is-out'}" role="radio" aria-checked="${st.pick === t}" aria-label="${esc(hero ? `${hero.name}${color ? ', ' + color : ''}, level ${st.heroLevels[k]}, ${B.left[t] ? 'ready' : 'deployed'}` : `${F.TROOPS[t].name}, ${B.left[t] || 0} ready`)}" data-rlr-pick="${t}"><span class="rl-tc-ic" aria-hidden="true">${hero ? heroIcon(k, st.heroDragons?.[k]) : picOf(t, MY_HOUSE, true)}</span><b>${hero ? 'Lv ' + st.heroLevels[k] : B.left[t] || 0}</b><small>${esc(hero ? hero.name : F.TROOPS[t].name)}</small></button>`;
  }).join('');
}
function score(st) {
  const B = st.B;
  const html = `${starsHTML(B.stars())}<b>${B.pct()}%</b>${st.expedition ? '' : `<span class="rlr-got">${curHTML('gold', B.got.gold)}${curHTML('grain', B.got.grain)}</span>`}`;
  const el = st.el.querySelector('[data-rlr-score]');
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  const left = st.t0 ? Math.max(0, F.RAID_S - st.t) : F.RAID_S, clock = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const c = st.el.querySelector('[data-rlr-clock]');
  if (c.textContent !== clock) c.textContent = clock;
  c.classList.toggle('is-low', !!st.t0 && left < 30);
}
// bars over damaged buildings (views/realm-replay.js draws them too): one element a building, kept while it's damaged,
// touched only when its health or place on the screen changes (this runs every frame of a fight)
export function bars(st) {
  if (!st.v) return;
  const box = st.el.querySelector('.rl-tags'), have = st.hpBars || (st.hpBars = new Map()), now = new Set();
  st.B.bl.forEach(b => {
    if (b.dead || b.wall || !(b.hp < b.max)) return;
    now.add(b.i);
    let e = have.get(b.i);
    if (!e || !e.el.isConnected) {
      const el = document.createElement('div');
      el.className = 'rlr-hp'; el.dataset.b = b.i; el.innerHTML = '<i></i>';
      box.prepend(el);
      have.set(b.i, e = {el, w: '', t: ''});
    }
    const w = (b.hp / b.max * 100).toFixed(0) + '%';
    if (w !== e.w) { e.w = w; e.el.firstChild.style.width = w; }
    const p = st.v.project(b.cx, b.cy, b.size > 2 ? 2.6 : 1.7), t = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    if (t !== e.t) { e.t = t; e.el.style.transform = t; }
  });
  have.forEach((e, i) => { if (!now.has(i)) { e.el.remove(); have.delete(i); } });
}
export function floatText(st, x, y, text, c) {
  const p = st.v.project(x, y, 2.6), el = document.createElement('div');
  el.className = `rl-float is-${c}`; el.textContent = text;
  el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
  st.el.querySelector('.rl-tags').appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

function send(st, tile) {
  const B = st.B;
  if (!F.mayPlay() || st.profile !== F.profileKey() || st.dead || !tile || B.over || st.done) return false;
  if (!B.left[st.pick]) {
    const next = DEPLOY_ORDER.find(t => B.left[t] > 0);
    if (!next) return false;
    st.pick = next;
  }
  if (!st.expedition && !st.t0 && F.dailyAttackLimited()) {
    F.sync();
    const why = F.attackWhy(F.mine(), st.key);
    if (why) { ui.toast(why, {icon: 'lock'}); return false; }
  }
  const u = st.expedition ? B.deploy(st.pick, tile.x, tile.y) : F.deployRaid(F.mine(), st.key, B, st.pick, tile.x, tile.y);
  if (!u) { st.v.showZone(true); return false; }
  if (!st.t0) {
    st.t0 = performance.now(); st.el.querySelector('[data-rlr-quit]').textContent = 'End';
    if (st.expedition) st.el.querySelector('[data-rlr-msg]').hidden = true;
    if (!st.expedition && F.dailyAttackLimited()) { F.touch(); F.flush(); }
  }
  ui.haptic('selection');
  st.el.querySelector('[data-rlr-troops]').innerHTML = troopsHTML(st);
  return true;
}

/** The attack's end: the take, the glory, the Chronicle, the card. */
function finish(st, quiet = false) {
  if (st.dead || st.done || st.profile !== F.profileKey() || !F.mayPlay()) return;
  st.done = true;
  const B = st.B, r = B.result(), s = F.mine(), now = Date.now();
  if (!B.drops.length) return;
  if (st.expedition) {
    if (!data.isOwner()) return;
    const improved = recordExpedition(s, st.key, r);
    if (improved) { F.touch(); F.flush(); }
    if (!quiet) {
      const end = st.el.querySelector('[data-rlr-end]');
      end.hidden = false;
      end.innerHTML = `<div class="rlr-card"><p class="rlr-card-k">${r.stars ? 'Stage cleared' : 'Try again'}</p>${starsHTML(r.stars, true)}`
        + `<p class="rlr-card-p">${r.pct}% of ${esc(st.T.name)} knocked down</p>`
        + `<p class="rlr-card-tp">${improved ? 'New personal best · ' : ''}No troops or resources spent</p>`
        + `<button type="button" class="btn btn-primary btn-block" data-rlr-home>Back to your realm</button></div>`;
      ui.haptic(r.stars ? 'success' : 'warning');
    }
    return;
  }
  const ta = F.gloryFor(r.stars, st.T.th);
  // (the battle goes with it, for its replay: core/realm.js snapOf keeps the lot, the drops and where it ended)
  const rec = {id: `a${now.toString(36)}`, vs: st.T.key, nm: st.T.name, at: now, st: r.stars, pc: r.pct, lt: [r.got.gold, r.got.grain], ta, hr: r.heroes};
  // (another player's realm: what it took from each of their buildings goes on the record, for their realm to take off
  // itself, and who raided them: your house and name)
  if (st.T.pvp) F.finishPlayerRaid(s, st.T, B, Object.assign(rec, {by: houseName(s), bw: data.me() ? data.name(data.me()) : (data.user()?.board || data.user()?.name || data.guest() || '')}), r.used, now);
  else F.finishRaid(s, rec, r.used, now, B);
  F.touch();
  F.flush();
  if (quiet) return;
  const end = st.el.querySelector('[data-rlr-end]');
  end.hidden = false;
  end.innerHTML = `<div class="rlr-card"><p class="rlr-card-k">${r.stars === 3 ? 'Sacked' : r.stars ? 'Victory' : 'Defeat'}</p>${starsHTML(r.stars, true)}`
    + `<p class="rlr-card-p">${r.pct}% of ${esc(st.T.name)} knocked down</p><div class="rlr-card-got">${curHTML('gold', r.got.gold)}${curHTML('grain', r.got.grain)}</div>`
    + (ta ? `<p class="rlr-card-tp">+${ta} glory</p>` : '')
    + `<button type="button" class="btn btn-primary btn-block" data-rlr-home>Back to your realm</button></div>`;
  ui.haptic(r.stars ? 'success' : 'warning');
}

export default {
  id: 'realm-raid',
  chrome: 'none',
  title: 'Attack',

  render() { return F.mayPlay() ? shellHTML() : '<div class="rl rl-none"></div>'; },

  mount(el, ctx) {
    if (!F.mayPlay()) return;
    const key = decodeURIComponent((ctx.params && ctx.params.key) || '');
    const st = {el, ctx, key, expedition: isExpedition(key), v: null, B: null, T: null, pick: null, t0: 0, t: 0, done: false, dead: false, hold: null, deadSig: '', coinAt: 0, speed: savedSpeed(), last: 0};
    ST.set(ctx, st);
    st.profile = F.profileKey();
    speedBtn(st);
    st.stopProfile = data.subscribe(type => {
      if (type === 'me') {
        st.dead = true; st.done = true; stopHold(st);
        if (st.v) { st.v.dispose(); st.v = null; }
        el.replaceChildren();
      }
    });
    el.addEventListener('click', e => {
      if (st.dead || !F.mayPlay()) return;
      if (e.target.closest('[data-rlr-home]')) { ctx.back(); return; }
      if (e.target.closest('[data-rlr-speed]')) {
        st.speed = SPEEDS[(SPEEDS.indexOf(st.speed) + 1) % SPEEDS.length];
        ui.lsSet(SPEED_KEY, st.speed); speedBtn(st); ui.haptic('selection');
        return;
      }
      if (e.target.closest('[data-rlr-quit]')) {
        if (st.t0 && !st.done) { st.B.end(); finish(st); return; }
        ctx.back();
        return;
      }
      const p = e.target.closest('[data-rlr-pick]');
      if (p) { st.pick = p.dataset.rlrPick; el.querySelector('[data-rlr-troops]').innerHTML = troopsHTML(st); ui.haptic('selection'); }
    });
    const begin = () => {
      if (st.dead || !F.mayPlay()) return;
      const msg = el.querySelector('[data-rlr-msg]');
      if (st.expedition && !data.isOwner()) { msg.hidden = false; msg.textContent = 'That attack is unavailable.'; return; }
      if (!daily.LB.ready) { msg.hidden = false; msg.textContent = 'Riding out…'; const off = ctx.on('daily', type => { if (type === 'lb') { off(); begin(); } }); return; }
      F.sync();
      // (raids open at Castle level 3, and only on realms up to a level above your Castle: core/realm.js attackOpen,
      // canTarget)
      const locked = lockedWhy(F.mine(), key);
      if (locked) { msg.hidden = false; msg.textContent = locked; return; }
      const s = F.mine(), T = st.expedition ? expeditionTarget(s, key) : targetOf(key);
      if (T.why) { msg.hidden = false; msg.textContent = T.why; return; }
      const army = st.expedition ? T.army : Object.assign({}, s.ar);
      st.heroLevels = st.expedition ? T.heroes : F.heroLevels(s);
      st.heroDragons = st.expedition ? {} : F.heroDragons(s);
      if (!st.expedition && !F.roomOf(army) && !Object.keys(F.heroArmy(s)).length) { msg.hidden = false; msg.textContent = 'Recruit the Knight Hero, choose a dragon and build its hatchery, or train troops first (Army, in your realm).'; return; }
      msg.hidden = true;
      st.T = T;
      if (T.pvp) T.name = houseName(T.base, T.who);
      st.B = makeBattle(T.base, T.loot, army, {heroes: st.heroLevels, dragons: st.heroDragons, ...(st.expedition ? {defenders: {}} : {})});
      st.pick = DEPLOY_ORDER.find(t => st.B.left[t] > 0);
      el.querySelector('[data-rlr-who]').innerHTML = `<span class="rl-tg-lv">${T.th}</span><span><b>${esc(T.name)}</b><small>${st.expedition ? 'Expedition · loaned troops' : T.loot.total.gold || T.loot.total.grain ? `To take ${curHTML('gold', T.loot.total.gold)} ${curHTML('grain', T.loot.total.grain)}` : T.pvp ? 'Nothing stored to take' : 'Sacked today: nothing left to take'}</small></span>`;
      el.querySelector('[data-rlr-troops]').innerHTML = troopsHTML(st);
      if (st.expedition) { msg.hidden = false; msg.style.pointerEvents = 'none'; msg.textContent = T.tip; }
      score(st);
      start3d(st);
    };
    begin();
  },

  unmount(el, ctx) {
    const st = ST.get(ctx);
    if (!st) return;
    if (st.B && st.t0 && !st.done) { st.B.end(); finish(st, true); }
    st.dead = true;
    clearTimeout(st.idleT);
    stopHold(st);
    if (st.stopProfile) st.stopProfile();
    if (st.v) st.v.dispose();
    ST.delete(ctx);
  }
};

function stopHold(st) { if (st.hold) { clearTimeout(st.hold.wait); clearInterval(st.hold.iv); st.hold = null; } }
async function start3d(st) {
  const ok = await (D3 ? D3.load() : import('./realm-3d.js').then(m => { D3 = m; return m.load(); }));
  if (st.dead || !F.mayPlay()) return;
  const host = st.el.querySelector('.rl-gl');
  if (!ok) { host.innerHTML = '<div class="rl-loading">This phone can’t show the attack in 3D.</div>'; return; }
  host.innerHTML = '';
  const house = houseOf(st.T.key);
  st.v = D3.create(host, {house, zoom: 60, ...(st.T.pvp ? {scenery: st.T.sc} : {}), onTap: hit => { if (hit.tile) send(st, hit.tile); }, onCamera: () => bars(st)});
  st.v.setLot(st.T.base, {now: Date.now(), house});
  { const bx = F.boxOf(st.T.base); st.v.frame(bx.x0 - 3, bx.y0 - 3, bx.x1 + 3, bx.y1 + 3, 1); }
  st.el.querySelector('.rlr').__rl = st; // (for the checks' and tests' hands)
  st.v.raidStart(st.B, MY_HOUSE);
  st.el.querySelector('[data-rlr-troops]').innerHTML = troopsHTML(st);
  // hold to keep sending (where the finger is)
  const cv = st.v.canvas;
  cv.addEventListener('pointerdown', e => {
    stopHold(st);
    const at = {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false};
    st.hold = {at, iv: 0, wait: setTimeout(() => { if (st.hold && st.hold.at === at && !at.moved) st.hold.iv = setInterval(() => send(st, st.v.tileAt(at.x, at.y)), 130); }, 320)};
  });
  cv.addEventListener('pointermove', e => {
    if (!st.hold) return;
    const a = st.hold.at;
    a.x = e.clientX; a.y = e.clientY;
    if (!st.hold.iv && Math.hypot(a.x - a.x0, a.y - a.y0) > 9) a.moved = true;
  });
  cv.addEventListener('pointerup', () => stopHold(st)); cv.addEventListener('pointercancel', () => stopHold(st));
  st.v.setAnim(now => {
    if (st.dead) return false;
    const B = st.B;
    // (the battle's clock runs at the raid's speed: each frame moves it on by the time since the last, times that;
    // at most a quarter second a frame, so coming back to the app doesn't fight the rest of the raid in one frame)
    if (st.t0 && !B.over) {
      st.t = Math.min(F.RAID_S, st.t + Math.min(.25, Math.max(0, now - (st.last || st.t0)) / 1000) * st.speed);
      B.run(st.t + .1);
    }
    st.last = now;
    st.v.raidFrame(st.t0 ? st.t : 0, now);
    // buildings down: rubble
    const sig = B.bl.filter(b => b.dead).map(b => b.i).join(',');
    if (sig !== st.deadSig) { st.deadSig = sig; st.v.setLot(st.T.base, {now: Date.now(), house, gone: new Set(B.bl.filter(b => b.dead).map(b => b.i))}); }
    for (; st.coinAt < B.fx.length; st.coinAt++) {
      const e = B.fx[st.coinAt];
      if (e.k === 'coin' && e.n >= 1) floatText(st, e.x, e.y, `+${nf(e.n)}`, e.c);
    }
    score(st);
    if (B.over && !st.done) finish(st);
    // (before the first troop's down nothing's fighting: the defenders' idling at about 20 frames a second is plenty, and
    // a tap or a pan draws at once)
    if (!st.t0 && !st.done) {
      clearTimeout(st.idleT);
      st.idleT = setTimeout(() => { if (!st.dead && st.v) st.v.want(); }, 50);
      return false;
    }
    return !st.done || (now - (st.endAt || (st.endAt = now))) < 2000;
  });
}
