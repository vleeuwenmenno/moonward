// js/link-ui.js - Little Moon Farm: the part of a machine window that is about its data link (mach-link.js)
import { gm } from './state.js';
import { ITEMN, atPod, ic } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { currentXM } from './machines.js';
import { linksOf } from './datanet.js';
import { addLink, canLink, dropLink, feeds, linkOf, linkState } from './mach-link.js';
import { bagFits, give, hud, isOn, no, panel } from './ui.js';

// the machine whose window is open, or null: the printer and furnace of the shelter cannot have a link
const host = () => {
  const m = isOn('machine') && currentXM(), on = m ? 'g' + m.id : atPod() ? null : isOn('craft') ? 'print' : isOn('machine') ? gm.curM : null;
  return on && canLink(on) ? on : null;
};
export function linkRow() {
  const on = host(), o = on && linkOf(on);
  if (!on || !o && !(gm.S.bag.dlink > 0)) return '';
  if (!o) return `<div class="item mlink">${ic('dlink')}<div>Data link<small>Lets this machine use your storage</small></div><button data-x="mladd">Install</button></div>`;
  const s = linkState(o), l = feeds(on), lone = !linksOf('g' + o.id).length;
  return `<div class="item mlink">${ic('dlink')}<div>Data link<small class="${s.on ? '' : 'off'}">${s.t}</small></div>${lone && gm.S.bag.dcable > 0 ? '<button data-x="mlwire">Connect</button>' : `<button class="ml" data-x="mlsend" aria-pressed="${!!o.send}" title="Finished items go to the storage by themselves">Auto-store · ${o.send ? 'On' : 'Off'}</button>`}<button data-x="mloff">Remove</button></div>`
    + (l.length ? `<div class="cap"><span>Keep making, from storage</span></div><div class="cats">${[['', ''], ...l].map(([f, p]) => `<button class="${(o.feed || '') === f ? 'on' : ''}" data-x="mlfeed:${f}" aria-pressed="${(o.feed || '') === f}">${p ? ic(p) + ITEMN[p] + (l.filter(q => q[1] === p).length > 1 ? ' from ' + ITEMN[f].toLowerCase() : '') : 'Nothing'}</button>`).join('')}</div>` : '');
}
export const isLinkCmd = a => ['mladd', 'mloff', 'mlwire', 'mlsend', 'mlfeed'].includes(a);
export function linkCmd(a, k) {
  const on = host(), o = on && linkOf(on);
  if (!on || !o === (a !== 'mladd')) return;
  if (a === 'mladd') {
    if (!(gm.S.bag.dlink > 0)) return;
    if (!--gm.S.bag.dlink) delete gm.S.bag.dlink;
    if (gm.hand?.k === 'dlink') gm.hand = null;
    addLink(on);
    sfx('buy');
  } else if (a === 'mloff') {
    if (!bagFits({ dlink: 1, dcable: linksOf('g' + o.id).length })) { no('Make room for the link and its cables'); return; }
    give('dcable', dropLink(o));
    give('dlink', 1);
    sfx('drop');
  } else if (a === 'mlwire') { panel(null); gm.wire = { a: 'g' + o.id, data: 1 }; sfx('tap'); hud(); return; }
  else if (a === 'mlsend') { o.send = o.send ? 0 : 1; sfx('switch'); }
  else if (!k) { delete o.feed; sfx('switch'); }
  else if (feeds(on).some(f => f[0] === k)) { o.feed = k; sfx('switch'); }
  save(); hud();
}
