// Three optional saved village arrangements. Only tile coordinates are ever restored.
import * as F from './realm.js';
export const SLOT_COUNT = 3;
const MAX_PLACEMENTS = 512;
const validSlot = i => Number.isInteger(i) && i >= 0 && i < SLOT_COUNT;

export function cleanSlots(value) {
  const out = {};
  for (let i = 0; i < SLOT_COUNT; i++) {
    const raw = value?.[i];
    if (!raw || !Number.isSafeInteger(raw.at) || raw.at < 1 || !Array.isArray(raw.tiles) || raw.tiles.length > MAX_PLACEMENTS) continue;
    const taken = new Set(), tiles = [];
    for (const row of raw.tiles) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const {id, type, x, y} = row, size = Object.hasOwn(F.KINDS, type) ? F.KINDS[type].size : 0;
      if (!Number.isSafeInteger(id) || id < 1 || taken.has(id) || !size || !Number.isInteger(x) || !Number.isInteger(y)
          || !F.fits({b: []}, size, x, y)) continue;
      taken.add(id); tiles.push({id, type, x, y});
    }
    if (tiles.length !== raw.tiles.length || tiles.filter(t => t.type === 'keep').length !== 1) continue;
    const map = {b: []};
    if (!tiles.every(({id, type, x, y}) => {
      if (!F.fits(map, F.KINDS[type].size, x, y)) return false;
      map.b.push({i: id, t: type, x, y}); return true;
    })) continue;
    out[i] = {at: raw.at, tiles: tiles.sort((a, b) => a.id - b.id)};
  }
  return out;
}

export function mergeSlots(a, b) {
  const left = cleanSlots(a), right = cleanSlots(b), out = {};
  for (let i = 0; i < SLOT_COUNT; i++) {
    const l = left[i], r = right[i];
    if (!l && !r) continue;
    // Deterministic even for simultaneous writes on two devices.
    out[i] = !r || (l && (l.at > r.at || (l.at === r.at && JSON.stringify(l.tiles) >= JSON.stringify(r.tiles)))) ? l : r;
  }
  return out;
}

export function saveSlot(s, i, now = Date.now()) {
  if (!validSlot(i) || !Array.isArray(s?.b)) return false;
  const slots = cleanSlots(s.layoutSlots);
  const next = cleanSlots({[i]: {at: Math.max(now, (slots[i]?.at || 0) + 1), tiles: s.b.map(b => ({id: b.i, type: b.t, x: b.x, y: b.y}))}})[i];
  if (!next) return false;
  s.layoutSlots = {...slots, [i]: next};
  return true;
}

export function previewSlot(s, i) {
  if (!validSlot(i) || !Array.isArray(s?.b)) return {ok: false, why: 'No saved layout'};
  const slot = cleanSlots(s.layoutSlots)[i];
  if (!slot) return {ok: false, why: 'No saved layout'};
  const saved = new Map(slot.tiles.map(row => [row.id, row])), plan = {b: []};
  let newer = 0;
  for (const b of s.b) {
    const row = saved.get(b.i), match = row && row.type === b.t;
    if (!match) newer++;
    const x = match ? row.x : b.x, y = match ? row.y : b.y;
    if (!F.fits(plan, F.KINDS[b.t].size, x, y)) return {ok: false, why: 'A newer building blocks this layout. Move it or save a new layout.'};
    plan.b.push({...b, x, y});
  }
  return {ok: true, plan, newer, changed: plan.b.some((b, j) => b.x !== s.b[j].x || b.y !== s.b[j].y)};
}

export function applySlot(s, i) {
  const next = previewSlot(s, i);
  if (!next.ok || !next.changed) return next;
  const before = Object.fromEntries(s.b.map(b => [b.i, {x: b.x, y: b.y}]));
  next.plan.b.forEach((b, j) => { s.b[j].x = b.x; s.b[j].y = b.y; });
  return {...next, before};
}
