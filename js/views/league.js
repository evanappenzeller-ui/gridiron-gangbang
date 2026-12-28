// League keeps existing public routes. Analytical views share /league/standings
// with an explore= query so a link restores both the section and its filters.
import * as ui from '../core/ui.js';
import * as explore from './explore.js';
import {youButtonHTML} from './you.js';
import * as standings from './standings.js';
import * as seasons from './league-seasons.js';
import * as trophies from './hall-trophies.js';
import * as records from './hall-records.js';
import * as shame from './hall-shame.js';

const ANALYTICS = ['rivalries', 'finder', 'rewind'];
const SEGS = {standings, rivalries: explore, finder: explore, rewind: explore, seasons, trophies, records, shame};
const SEG_IDS = Object.keys(SEGS);
const SEG_ITEMS = SEG_IDS.map(id => ({id, label: id[0].toUpperCase() + id.slice(1)}));
export const segPath = seg => ANALYTICS.includes(seg) ? '/league/standings?explore=' + seg
  : '/league/' + (SEG_IDS.includes(seg) ? seg : 'standings');

function segOf(ctx) {
  const s = ctx?.params?.seg || /^\/(?:league|hall)\/([a-z]+)/.exec(ctx?.path || ctx?.route || '')?.[1] || 'standings';
  if (s === 'standings' && ANALYTICS.includes(ctx?.query?.explore)) return ctx.query.explore;
  return SEG_IDS.includes(s) ? s : 'standings';
}

const ST = new WeakMap();
function revealTab(st) {
  const rail = st.el.querySelector('.hl-seg');
  const active = rail.querySelector('[aria-selected="true"]');
  if (!active || !rail.clientWidth) return;
  const r = rail.getBoundingClientRect(), b = active.getBoundingClientRect();
  if (b.left < r.left || b.right > r.right) rail.scrollLeft += b.left - r.left + (b.width - r.width) / 2;
}

function segHTML(value) {
  return `<div class="hl-seg ex-tabs" data-hscroll>${ui.seg({name: 'league-seg', items: SEG_ITEMS, value, label: 'League section'})}</div>`;
}

// Keep the segmented control on screen after a segment change that came from outside the control
// (a deep link, a legacy #records hash) while the old segment was scrolled far down, and for a segment the control
// opens for the first time (see restoreTop for the ones it has shown before).
function clampScroll(st, ctx) {
  const scr = ctx.screen, seg = st.el.querySelector('.hl-seg');
  if (!scr || !seg) return;
  const nav = scr.querySelector(':scope > .nav');
  const navH = nav ? nav.offsetHeight : 44;
  const top = seg.getBoundingClientRect().top - scr.getBoundingClientRect().top + scr.scrollTop;
  const max = Math.max(0, top - navH - 8);
  if (scr.scrollTop > max) scr.scrollTop = max;
}

// Horizontal rails (and the all-time table) keep their position across a quiet rebuild (a data reload).
const RAILS = ['.ff-rail', '.sc-rail', '.sm-rail', '.std-rail', '.std-tscroll', '.ls-years'];
function railPos(st) {
  return RAILS.map(sel => { const r = st.body.querySelector(sel); return r ? r.scrollLeft : 0; });
}
function restoreRails(st, pos) {
  RAILS.forEach((sel, i) => { const r = st.body.querySelector(sel); if (r && pos[i]) r.scrollLeft = pos[i]; });
}

// Each segment keeps its own place (st.tops: seg -> scrollTop, noted as it is left): going back to one with the
// control lands where you were in it, clamped to its height now. Deep links from outside still clamp instead.
function restoreTop(st, ctx, seg) {
  const scr = ctx.screen, top = st.tops[seg];
  if (!scr || top == null) return false;
  scr.scrollTop = Math.max(0, Math.min(top, scr.scrollHeight - scr.clientHeight));
  return true;
}

function unmountSeg(st, ctx) {
  try { SEGS[st.seg].unmount(st.body, ctx); } catch (e) { console.error(e); }
}
function swap(st, ctx, seg, {fade}) {
  unmountSeg(st, ctx);
  const body = st.body;
  const put = () => {
    body.innerHTML = SEGS[seg].render(ctx);
    body.dataset.seg = seg;
    st.seg = seg;
    SEGS[seg].mount(body, ctx);
  };
  if (fade && ctx.visible && !ui.RM) ui.crossfade(body, put, {duration: 120});
  else put();
}

// Warm what the other segments load on demand (Shame's numbers come from stats.js), so they open filled in.
function prefetch(seg) {
  ui.onIdle(() => { if (seg !== 'shame') shame.prefetch().catch(() => {}); });
}

export default {
  id: 'league',
  title: 'League',

  // Sorting is already available beside the standings heading.
  actions(ctx) {
    const seg = segOf(ctx);
    return (SEGS[seg].actions?.(ctx) || []).filter(action => action.id !== 'sort');
  },

  render(ctx) {
    const seg = segOf(ctx);
    return ui.largeTitle({title: 'League', trailing: youButtonHTML()})
      + segHTML(seg)
      + `<div class="hl-body" data-seg="${seg}">${SEGS[seg].render(ctx)}</div>`;
  },

  mount(el, ctx) {
    // The stylesheets are scoped to .v-league; the screen carries it under either registry id.
    if (ctx.screen) ctx.screen.classList.add('v-league');
    const seg = segOf(ctx);
    const st = {el, body: el.querySelector('.hl-body'), seg, path: ctx.path, tops: {}, fromCtl: null};
    ST.set(ctx, st);
    revealTab(st);
    el.addEventListener('ui:change', e => {
      if (!e.detail || e.detail.name !== 'league-seg') return;
      st.fromCtl = e.detail.value; // update() restores that segment's own place
      ctx.replace(segPath(e.detail.value));
    });
    SEGS[seg].mount(st.body, ctx);
    if (ctx.first) ui.stagger(el);
    prefetch(seg);
  },

  update(ctx) {
    const st = ST.get(ctx);
    if (!st) return;
    const seg = segOf(ctx);
    const segEl = st.el.querySelector('.hl-seg > .seg');
    if (segEl) ui.setSeg(segEl, seg, {animate: false});
    revealTab(st);
    // 'params' also arrives for a link to the route already shown (same path): re-run the focus then.
    const routed = ctx.reason === 'params' || ctx.path !== st.path;
    st.path = ctx.path;
    const fromCtl = st.fromCtl === seg;
    st.fromCtl = null;
    if (seg !== st.seg && ctx.screen) st.tops[st.seg] = ctx.screen.scrollTop; // the segment being left
    if (ctx.reason === 'data') {
      // league.json changed: rebuild the segment quietly, keeping the page and rail positions.
      const same = seg === st.seg;
      if (!same) clampScroll(st, ctx);
      const top = ctx.screen ? ctx.screen.scrollTop : 0;
      const rails = same ? railPos(st) : null;
      swap(st, ctx, seg, {fade: false});
      if (ctx.screen) ctx.screen.scrollTop = top;
      if (rails) restoreRails(st, rails);
      if (routed && SEGS[seg].params) SEGS[seg].params(ctx, 'params');
      return;
    }
    if (routed) {
      if (seg === st.seg) {
        // Same segment, new params (a different record in focus, another Shame scope).
        if (SEGS[seg].params) SEGS[seg].params(ctx, 'params');
      } else if (fromCtl && st.tops[seg] != null) {
        swap(st, ctx, seg, {fade: true});
        restoreTop(st, ctx, seg);
      } else {
        clampScroll(st, ctx); // before the swap, so a record focused by the new segment's mount keeps its scroll
        swap(st, ctx, seg, {fade: true});
        // The new segment's mount skips the focus param under 'me'; apply it as the route change it is.
        if (ctx.reason !== 'params' && SEGS[seg].params) SEGS[seg].params(ctx, 'params');
      }
    }
    // 'me': Standings rebuilds (your rows), Trophies patches its highlights in place (the rails and the champion
    // moment are left alone), Shame refills quietly; Records has nothing that depends on it.
    if (ctx.reason === 'me' && SEGS[st.seg].me) SEGS[st.seg].me(ctx);
  },

  onShow(ctx) {
    const st = ST.get(ctx);
    if (st) revealTab(st);
    if (st && SEGS[st.seg].show) SEGS[st.seg].show(ctx);
  },

  // Media stops its videos when the tab hides.
  onHide(ctx) {
    const st = ST.get(ctx);
    if (st && SEGS[st.seg].hide) SEGS[st.seg].hide(ctx);
  },

  onAction(id, ctx) {
    const st = ST.get(ctx);
    if (st && SEGS[st.seg].onAction) return SEGS[st.seg].onAction(id, ctx);
  },

  unmount(el, ctx) {
    const st = ST.get(ctx);
    if (!st) return;
    unmountSeg(st, ctx);
    ST.delete(ctx);
  }
};

