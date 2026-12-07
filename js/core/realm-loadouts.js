// Keepfall training presets, local to this browser and active profile. Presets are counts, not
// additional troops: Quick Train tops up the ready army and existing queue to the chosen mix.
import {armyRoom, canTrain, roomOf, TROOPS, TROOP_ORDER, train} from './realm.js';

const KEY = 'gg-keepfall-army-presets-v1:';
export const SLOT_COUNT = 3;
export const MAX_TROOP_COUNT = 999;
const STARTERS = [{footman: 6}, {footman: 4, archer: 4}, {}];

export function cleanMix(mix) {
  return Object.fromEntries(TROOP_ORDER.map(key => {
    const n = Number(mix?.[key]);
    return [key, Number.isFinite(n) ? Math.max(0, Math.min(MAX_TROOP_COUNT, Math.floor(n))) : 0];
  }).filter(([, n]) => n > 0));
}

export function readPresets(profile, storage) {
  let saved;
  try { if (profile) saved = JSON.parse((storage ?? globalThis.localStorage).getItem(KEY + profile)); }
  catch { /* Unavailable or malformed browser storage: use the starter slots. */ }
  return Array.from({length: SLOT_COUNT}, (_, i) => cleanMix(Array.isArray(saved) && saved[i] ? saved[i] : STARTERS[i]));
}

export function writePreset(profile, i, mix, storage) {
  if (!profile || !Number.isInteger(i) || i < 0 || i >= SLOT_COUNT) return false;
  try {
    const store = storage ?? globalThis.localStorage;
    const presets = readPresets(profile, store);
    presets[i] = cleanMix(mix);
    store.setItem(KEY + profile, JSON.stringify(presets));
    return true;
  } catch { return false; }
}

export function enlisted(s) {
  const totals = {...s.ar};
  for (const [t, n] of s.q) totals[t] = (totals[t] || 0) + n;
  return cleanMix(totals);
}

// Stage every requested troop against normal rules, including the order's combined cost
// and space. Commit only if all can be queued; preserve an existing queue's active timer.
export function planPreset(s, mix, now = Date.now()) {
  const target = cleanMix(mix), have = enlisted(s);
  const missing = TROOP_ORDER.map(t => [t, (target[t] || 0) - (have[t] || 0)]).filter(([, n]) => n > 0);
  const need = missing.reduce((n, [, count]) => n + count, 0);
  const cost = missing.reduce((n, [t, count]) => n + TROOPS[t].cost * count, 0);
  const room = missing.reduce((n, [t, count]) => n + TROOPS[t].room * count, 0);
  const fail = why => ({ok: false, why, need, cost, room, missing});
  if (!Object.keys(target).length) return fail('Set troop counts first');
  if (!need) return fail('Already ready or in training');
  if (roomOf(target) > armyRoom(s) && armyRoom(s)) return fail('This preset is larger than your war camps');
  const draft = {...s, r: {...s.r}, q: s.q.map(row => [...row])};
  for (const [t, count] of missing) {
    const check = canTrain(draft, t, count);
    if (!check.ok) return fail(check.why);
    train(draft, t, count, now);
  }
  return {ok: true, need, cost, room, missing, draft};
}


export function queuePreset(s, mix, now = Date.now()) {
  const {draft, ...result} = planPreset(s, mix, now);
  if (result.ok) {
    s.r.grain = draft.r.grain;
    s.q = draft.q;
    s.qs = draft.qs;
  }
  return result;
}
