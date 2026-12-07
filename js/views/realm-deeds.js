import {claimDeed, deedBoard} from '../core/realm-deeds.js';

const fmt = n => n.toLocaleString('en-US');
const date = new Intl.DateTimeFormat('en-US', {weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'});
const shield = '<svg class="ic" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 4v6c0 4-3 7-8 10-5-3-8-6-8-10V6z"/><path d="M12 7v8m-3-3 3 3 3-3"/></svg>';
const row = (item, label, {locked = false} = {}) => {
  const progress = Math.min(item.goal, item.complete ? item.goal : item.progress);
  return '<article class="rl-building-row" style="display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:8px;align-items:center;cursor:default">'
    + '<span class="rl-building-pic" aria-hidden="true">' + shield + '</span>'
    + '<div><b>' + item.title + '</b><small>' + label + '</small>'
    + '<progress style="display:block;width:100%;max-width:12rem" aria-label="' + item.title + ' progress" value="' + progress + '" max="' + item.goal + '"></progress>'
    + '<small>' + fmt(progress) + ' / ' + fmt(item.goal) + ' ' + item.unit + '</small></div>'
    + (item.complete ? '<small>Claimed</small>'
      : item.ready ? '<button type="button" class="rl-act is-go" style="min-height:44px;cursor:pointer" aria-label="Claim ' + item.title + '" data-rl-claim-deed="' + item.id + '">Claim</button>'
      : locked ? '<small>Locked</small>' : '')
    + '</article>';
};

export function deedsHTML(s, now = Date.now()) {
  const b = deedBoard(s, now);
  return '<div class="rl-sh-big"><span class="rl-amt">' + b.deedCount + ' / ' + b.maxDeeds
    + '</span><small>permanent badges earned</small></div>'
    + '<p class="rl-sh-note">Claim marks for what your House accomplishes. Marks are honorary and don’t spend or grant resources.</p>'
    + '<h3 class="rl-sh-h">Weekly contracts <span>' + b.weekMarks + ' of ' + b.contracts.length + ' claimed</span></h3>'
    + '<p class="rl-sh-note">' + (b.castle < 3 ? 'Raise your Castle to level 3 to enter weekly contracts. ' : '')
    + 'Only ordinary raids count. New contracts arrive ' + date.format(b.nextAt) + ' at 00:00 UTC.</p>'
    + (b.recentMarks ? '<p class="rl-sh-note">' + fmt(b.recentMarks) + ' weekly marks earned in the last 26 weeks.</p>' : '')
    + '<div class="rl-building-list">' + b.contracts.map(c => row(c, 'Weekly mark', {locked: b.castle < 3})).join('') + '</div>'
    + '<h3 class="rl-sh-h">House deeds</h3><div class="rl-building-list">'
    + b.deeds.map(d => row(d, d.complete ? 'All ' + d.maxTier + ' tiers claimed' : 'Tier ' + d.tier + ' of ' + d.maxTier)).join('')
    + '</div>';
}

// bind to a stable sheet wrapper; getRealm and canClaim are evaluated on the tap, not captured per render.
export function bindDeeds(el, {getRealm, onChange, canClaim = () => false, clock = Date.now} = {}) {
  const click = e => {
    const button = e.target?.closest?.('button[data-rl-claim-deed]');
    if (!button || !el.contains(button) || !canClaim()) return;
    if (claimDeed(getRealm?.(), button.dataset.rlClaimDeed, clock())) onChange?.(button);
  };
  el.addEventListener('click', click);
  return () => el.removeEventListener('click', click);
}
